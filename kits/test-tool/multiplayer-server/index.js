import { createServer } from "node:http";
import {
  createHash,
  createHmac,
  timingSafeEqual,
  randomInt,
  randomBytes,
} from "node:crypto";
import { resultQueue } from "./results.js";
import { jwtVerify, createRemoteJWKSet } from "jose";
import { WebSocketServer, WebSocket } from "ws";

const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
const mac = (key, text) => createHmac("sha256", key).update(text).digest();
const send = (socket, data) => {
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(data));
};
const maxRooms = 32;
const gates = 12;

export function createRace({
  platform,
  game,
  key,
  gateMs = 1600,
  joinMs = 60000,
  resultFile = ":memory:",
}) {
  const origin = new URL(platform);
  if (
    origin.origin !== platform ||
    (origin.protocol !== "https:" &&
      platform !== "http://127.0.0.1:" + origin.port) ||
    !uuid.test(game) ||
    !key
  )
    throw Error("Invalid server configuration");
  const keys = createRemoteJWKSet(
    new URL("/.well-known/playroom-keys.json", platform),
    { timeoutDuration: 4000 },
  );
  const signing = mac(
    createHash("sha256").update(key).digest(),
    "playroom.allocate.v1",
  );
  const rooms = new Map();
  const resumes = new Map();
  const digest = (token) => createHash("sha256").update(token).digest("hex");
  const server = createServer(
    { requestTimeout: 10000, headersTimeout: 5000 },
    async (req, res) => {
      const finish = (status) => res.writeHead(status).end();
      if (
        req.method === "GET" &&
        ["/race/playroom/health", "/playroom/health"].includes(req.url)
      )
        return res
          .writeHead(200, { "content-type": "application/json" })
          .end(JSON.stringify({ ok: true }));
      if (req.method !== "POST" || req.url !== "/allocate") return finish(404);
      try {
        const stamp = req.headers["x-playroom-timestamp"],
          signature = req.headers["x-playroom-signature"];
        if (
          !/^\d{10}$/.test(stamp) ||
          Math.abs(Date.now() / 1000 - Number(stamp)) > 60 ||
          !/^v1=[a-f0-9]{64}$/.test(signature)
        )
          return finish(401);
        const chunks = [];
        let size = 0;
        for await (const chunk of req) {
          size += chunk.length;
          if (size > 4096) return finish(413);
          chunks.push(chunk);
        }
        const body = Buffer.concat(chunks);
        if (
          !timingSafeEqual(
            mac(signing, Buffer.concat([Buffer.from(stamp + "."), body])),
            Buffer.from(signature.slice(3), "hex"),
          )
        )
          return finish(401);
        const { session, release, players } = JSON.parse(body);
        if (
          !uuid.test(session) ||
          session !== req.headers["idempotency-key"] ||
          !Number.isSafeInteger(release) ||
          release < 1 ||
          !Array.isArray(players) ||
          players.length < 2 ||
          players.length > 4 ||
          new Set(players).size !== players.length ||
          !players.every((id) => typeof id === "string" && uuid.test(id))
        )
          return finish(400);
        const allocation = JSON.stringify([release, players]);
        const existing = rooms.get(session);
        if (existing)
          return finish(existing.allocation === allocation ? 200 : 409);
        if (rooms.size >= maxRooms || !outbox.canAllocate(session, rooms.size))
          return finish(503);
        const room = {
          session,
          release,
          allocation,
          players,
          seats: new Map(),
          phase: "waiting",
          gate: 0,
          pauseBudget: 15000,
          usedProofs: [],
        };
        rooms.set(session, room);
        room.timer = setTimeout(() => end(room, "expired"), joinMs);
        return finish(200);
      } catch {
        return finish(400);
      }
    },
  );
  const outbox = resultQueue(
    server,
    resultFile,
    platform + "/" + game,
    callback,
  );
  function checkpoint(room) {
    const now = performance.now();
    const paused = room.phase === "paused";
    try {
      outbox.checkpoint({
        session: room.session,
        release: room.release,
        players: room.players,
        gate: room.gate,
        lane: room.lane,
        usedProofs: room.usedProofs,
        remainingMs: paused
          ? room.remainingMs
          : Math.max(0, room.deadline - now),
        expires:
          Date.now() + room.pauseBudget - (paused ? now - room.pausedAt : 0),
        seats: Array.from(
          room.seats,
          ([id, { score, choice, last, token }]) => [
            id,
            { score, choice, last, token },
          ],
        ),
      });
      return true;
    } catch {
      end(room, "unconfirmed");
      return false;
    }
  }
  for (const snapshot of outbox.restore()) {
    const budget = snapshot.expires - Date.now();
    if (budget <= 0 || budget > 15000) {
      outbox.forget(snapshot.session);
      continue;
    }
    const room = {
      ...snapshot,
      allocation: JSON.stringify([snapshot.release, snapshot.players]),
      seats: new Map(snapshot.seats),
      phase: "paused",
      pausedAt: performance.now(),
      pauseBudget: budget,
    };
    rooms.set(room.session, room);
    for (const [player, seat] of room.seats)
      resumes.set(seat.token, { room, seat, player });
    room.timer = setTimeout(() => end(room, "disconnected"), budget);
  }
  server.maxConnections = 192;
  const sockets = new WebSocketServer({
    server,
    path: "/race",
    maxPayload: 4096,
    perMessageDeflate: false,
  });
  // Browsers answer WebSocket pings automatically, including in background tabs.
  const awaitingPong = new WeakSet();
  const heartbeat = setInterval(() => {
    for (const socket of sockets.clients) {
      if (socket.readyState !== WebSocket.OPEN) continue;
      if (awaitingPong.has(socket)) socket.terminate();
      else {
        awaitingPong.add(socket);
        socket.pingSent = performance.now();
        socket.ping();
      }
    }
  }, 5000);
  heartbeat.unref();
  server.once("close", () => clearInterval(heartbeat));

  function end(room, phase) {
    clearTimeout(room.timer);
    room.phase = phase;
    server.emit("roundEnded", room.session, phase);
    try {
      outbox.forget(room.session);
    } catch {
      console.warn("Race cleanup failed");
    }
    for (const { socket, token } of room.seats.values()) {
      resumes.delete(token);
      send(socket, { phase });
      socket?.close();
    }
    // A late allocation retry must never restart this session.
    room.seats.clear();
    room.timer = setTimeout(() => rooms.delete(room.session), 120000);
    room.timer.unref();
  }
  async function callback(session, action, body) {
    return fetch(
      platform + "/api/multiplayer/sessions/" + session + "/" + action,
      {
        method: "POST",
        redirect: "error",
        headers: {
          "content-type": "application/json",
          authorization: "Bearer " + key,
        },
        body,
        signal: AbortSignal.timeout(4000),
      },
    );
  }
  async function report(room) {
    const results = Array.from(room.seats, ([player, seat]) => ({
      player,
      score: seat.score,
    }));
    for (const entry of results)
      entry.placement =
        1 + results.filter((other) => other.score > entry.score).length;
    const body = JSON.stringify({ idempotencyKey: room.session, results });
    return outbox.submit(room.session, body);
  }
  function broadcast(room) {
    const scores = room.players.map((id) => room.seats.get(id)?.score ?? null);
    for (const { socket, choice } of room.seats.values())
      send(socket, {
        choice,
        latencyMs: socket?.rtt,
        remainingMs: room.remainingMs,
        phase: room.phase,
        gate: room.gate,
        gates,
        lane: room.lane,
        scores,
        gateMs,
      });
  }
  function advance(room) {
    if (room.phase === "racing") {
      for (const seat of room.seats.values())
        if (seat.choice === room.lane) seat.score++;
      if (room.gate === gates) {
        room.phase = "reporting";
        broadcast(room);
        void report(room).then((ok) =>
          end(room, ok ? "recorded" : "unconfirmed"),
        );
        return;
      }
    }
    for (const seat of room.seats.values()) seat.choice = null;
    room.phase = "racing";
    room.gate++;
    room.lane = randomInt(3);
    runGate(room, gateMs);
  }
  function runGate(room, remainingMs) {
    room.phase = "racing";
    room.remainingMs = remainingMs;
    room.deadline = performance.now() + remainingMs;
    if (!checkpoint(room)) return;
    broadcast(room);
    room.timer = setTimeout(() => advance(room), remainingMs);
  }
  function pause(room) {
    if (room.phase === "paused") return;
    clearTimeout(room.timer);
    room.phase = "paused";
    room.pausedAt = performance.now();
    room.remainingMs = Math.max(0, room.deadline - room.pausedAt);
    if (!checkpoint(room)) return;
    room.timer = setTimeout(() => end(room, "disconnected"), room.pauseBudget);
    broadcast(room);
  }
  function attach(socket, room, seat, player) {
    seat.socket = socket;
    const secret = randomBytes(32).toString("base64url");
    seat.token = digest(secret);
    resumes.set(seat.token, { room, seat, player });
    send(socket, { seat: room.players.indexOf(player), resume: secret });
    socket.on("close", (code) => {
      if (seat.socket !== socket) return;
      if (room.phase === "waiting") return end(room, "disconnected");
      if (!["racing", "paused"].includes(room.phase)) return;
      if (
        (code !== 1006 && code !== 4001 && code !== 1001 && code !== 1000) ||
        socket.overLimit
      )
        return end(room, "disconnected");
      pause(room);
    });
    socket.on("message", (bytes, isBinary) => {
      if (
        socket.readyState !== WebSocket.OPEN ||
        isBinary ||
        room.phase !== "racing"
      )
        return;
      try {
        const { gate, lane } = JSON.parse(bytes);
        if (
          performance.now() < room.deadline &&
          gate === room.gate &&
          Number.isInteger(lane) &&
          lane >= 0 &&
          lane <= 2 &&
          seat.last !== gate
        ) {
          seat.last = gate;
          seat.choice = lane;
          checkpoint(room);
        }
      } catch {
        socket.close(1008);
      }
    });
  }
  function resume(socket, token) {
    const record = resumes.get(token);
    if (!record) throw Error();
    const { room, seat, player } = record;
    const elapsed = performance.now() - room.pausedAt;
    if (
      room.phase !== "paused" ||
      (seat.socket && seat.socket.readyState !== WebSocket.CLOSED) ||
      elapsed >= room.pauseBudget
    )
      throw Error();
    resumes.delete(token);
    attach(socket, room, seat, player);
    if (
      [...room.seats.values()].every(
        (s) => s.socket?.readyState === WebSocket.OPEN,
      )
    ) {
      clearTimeout(room.timer);
      room.pauseBudget -= elapsed;
      runGate(room, room.remainingMs);
    } else if (checkpoint(room)) broadcast(room);
  }
  sockets.on("connection", (socket) => {
    socket.on("pong", () => {
      if (awaitingPong.delete(socket))
        socket.rtt = Math.round(performance.now() - socket.pingSent);
    });
    // Allow short input bursts while bounding parsing during and after admission.
    let budget = 16;
    let last = performance.now();
    socket.on("message", () => {
      const now = performance.now();
      budget = Math.min(16, budget + (now - last) / 125) - 1;
      last = now;
      if (budget < 0) {
        socket.overLimit = true;
        socket.terminate();
      }
    });
    socket.on("error", () => socket.terminate());
    const timeout = setTimeout(() => socket.terminate(), 10000);
    socket.on("close", () => clearTimeout(timeout));
    socket.once("message", async (raw, binary) => {
      try {
        if (binary) throw Error();
        const ticket = raw.toString();
        if (ticket.startsWith("resume:")) {
          resume(socket, digest(ticket.slice(7)));
          clearTimeout(timeout);
          return;
        }
        const recovery = ticket.startsWith("recover:");
        const { payload: p, protectedHeader: h } = await jwtVerify(
          recovery ? ticket.slice(8) : ticket,
          keys,
          {
            issuer: platform,
            audience: game,
            algorithms: ["EdDSA"],
            typ: recovery ? "playroom-recovery+jwt" : "playroom-launch+jwt",
            maxTokenAge: recovery ? 15 : 120,
            requiredClaims: ["exp", "iat", "jti", "sub"],
          },
        );
        const room = rooms.get(p.session);
        if (
          !h.kid ||
          p.aud !== game ||
          p.game !== game ||
          p.exp - p.iat !== (recovery ? 15 : 120) ||
          typeof p.jti !== "string" ||
          !uuid.test(p.jti) ||
          room?.phase !== (recovery ? "paused" : "waiting") ||
          room.release !== p.release ||
          !room.players.includes(p.sub) ||
          (!recovery && room.seats.has(p.sub))
        )
          throw Error();
        if (recovery) {
          const seat = room.seats.get(p.sub);
          if (
            !seat ||
            room.usedProofs.includes(p.jti) ||
            room.usedProofs.length >= 64 ||
            socket.readyState !== WebSocket.OPEN
          )
            throw Error();
          room.usedProofs.push(p.jti);
          resume(socket, seat.token);
          clearTimeout(timeout);
          return;
        }
        const response = await callback(
          room.session,
          "joined",
          JSON.stringify({ game, ticket }),
        );
        if (
          response.status !== 200 ||
          (await response.json()).joined !== true ||
          room.phase !== "waiting" ||
          room.seats.has(p.sub) ||
          socket.readyState !== WebSocket.OPEN
        )
          throw Error();
        clearTimeout(timeout);
        const seat = { socket, score: 0, choice: null };
        room.seats.set(p.sub, seat);
        attach(socket, room, seat, p.sub);
        if (room.seats.size === room.players.length) {
          clearTimeout(room.timer);
          advance(room);
        } else broadcast(room);
      } catch {
        socket.close(1008, "Admission denied");
      }
    });
  });
  return server;
}
if (import.meta.main) {
  const { PLATFORM, GAME_ID, SERVER_KEY, PORT } = process.env;
  createRace({
    platform: PLATFORM,
    game: GAME_ID,
    key: SERVER_KEY,
    resultFile: process.env.RESULT_DB || "playroom-results.sqlite",
  }).listen(Number(PORT || 8080));
}
