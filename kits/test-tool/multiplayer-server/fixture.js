import { createServer } from "node:http";
import {
  createHash,
  createHmac,
  randomUUID,
  generateKeyPairSync,
  randomBytes,
} from "node:crypto";
import { once } from "node:events";
import { SignJWT } from "jose";

import { createRace } from "./index.js";

async function start(t, server) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  return "http://127.0.0.1:" + server.address().port;
}
export async function fixture(
  t,
  count = 2,
  gateMs = 70,
  joinMs = 5000,
  simulateOutage = true,
  createServerForGame = createRace,
) {
  let session = randomUUID();
  const game = randomUUID(),
    players = Array.from({ length: count }, () => randomUUID()),
    key = randomBytes(32).toString("hex");
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  const reports = [],
    used = new Set();
  const platform = await start(
    t,
    createServer(async (req, res) => {
      const reply = (status, data) =>
        res
          .writeHead(status, { "content-type": "application/json" })
          .end(JSON.stringify(data));
      if (req.url === "/.well-known/playroom-keys.json")
        return reply(200, {
          keys: [{ ...publicKey.export({ format: "jwk" }), kid: "fixture" }],
        });
      if (req.headers.authorization !== "Bearer " + key) return reply(403, {});
      let data = "";
      for await (const chunk of req) data += chunk;
      const path = "/api/multiplayer/sessions/" + session;
      if (req.url === path + "/joined") {
        const body = JSON.parse(data);
        if (body.game !== game || used.has(body.ticket)) return reply(403, {});
        used.add(body.ticket);
        return reply(200, { joined: true });
      }
      if (req.url === path + "/result") {
        reports.push(data);
        return simulateOutage && reports.length === 1
          ? reply(503, {})
          : reply(200, { recorded: true });
      }
      reply(404, {});
    }),
  );
  const server = createServerForGame({ platform, game, key, gateMs, joinMs });
  const connections = new Set();
  let blockedUntil = 0;
  server.prependListener("upgrade", (request, socket) => {
    if (Date.now() < blockedUntil) {
      socket.destroy();
      return;
    }
    connections.add(socket);
    socket.once("close", () => connections.delete(socket));
  });
  function interrupt() {
    blockedUntil = Date.now() + 3000;
    for (const socket of connections) socket.destroy();
  }
  const host = await start(t, server);
  let ended = false;
  server.on("roundEnded", (id) => {
    if (id === session) ended = true;
  });
  let allocation;
  async function openRound() {
    if (ended) {
      ended = false;
      session = randomUUID();
      used.clear();
      reports.length = 0;
      allocation = undefined;
    }
    // Concurrent seat requests share the same signed allocation.
    allocation ??= allocate()
      .then((status) => {
        if (status !== 200) throw Error("Local allocation failed");
      })
      .catch((error) => {
        allocation = undefined;
        throw error;
      });
    return allocation;
  }
  const url = host.replace("http", "ws") + "/race";
  const allocate = async (release = 1, valid = true) => {
    const body = JSON.stringify({ session, players, release });
    const stamp = String(Math.floor(Date.now() / 1000));
    const signing = createHmac(
      "sha256",
      createHash("sha256").update(key).digest(),
    )
      .update("playroom.allocate.v1")
      .digest();
    const signature = createHmac("sha256", signing)
      .update(stamp + "." + body)
      .digest("hex");
    return (
      await fetch(host + "/allocate", {
        method: "POST",
        body,
        headers: {
          "x-playroom-timestamp": stamp,
          "x-playroom-signature": valid ? "v1=" + signature : "invalid",
          "idempotency-key": session,
        },
      })
    ).status;
  };
  const ticket = (
    sub,
    release = 1,
    iat = Math.floor(Date.now() / 1000),
    recovery = false,
  ) =>
    new SignJWT({ game, session, release })
      .setProtectedHeader({
        alg: "EdDSA",
        kid: "fixture",
        typ: recovery ? "playroom-recovery+jwt" : "playroom-launch+jwt",
      })
      .setSubject(sub)
      .setAudience(game)
      .setIssuer(platform)
      .setIssuedAt(iat)
      .setExpirationTime(iat + (recovery ? 15 : 120))
      .setJti(randomUUID())
      .sign(privateKey);
  return {
    url,
    host,
    get session() {
      return session;
    },
    players,
    allocate,
    openRound,
    interrupt,
    game,
    ticket,
    reports,
    used,
  };
}
