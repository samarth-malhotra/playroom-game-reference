// The real worker in Cloudflare's own runtime on this machine, and a pretend Playroom beside it.
import {
  createHash,
  createHmac,
  generateKeyPairSync,
  randomBytes,
  randomUUID,
} from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { SignJWT } from "jose";
import { createTestHarness } from "wrangler";
import { WebSocket } from "ws";

/** The game these tests play. */
export const GAME = "tic-tac-toe";
export const secretName = (game) =>
  game.toUpperCase().replaceAll("-", "_") + "_SERVER_KEY";

/** Starts the worker with the settings that are deployed, apart from these. */
export async function startWorker({ secrets, vars }) {
  const server = createTestHarness({
    workers: [
      {
        configPath: new URL("../wrangler.jsonc", import.meta.url),
        secrets,
        vars,
      },
    ],
  });
  const { url } = await server.listen();
  return { server, host: url.host, hub: server.getWorker() };
}

export async function fixture(
  t,
  { limits = {}, resultStatus = () => 200, setUp = true } = {},
) {
  const session = randomUUID(),
    game = randomUUID(),
    players = [randomUUID(), randomUUID()];
  const key = randomBytes(32).toString("hex");
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  const reports = [],
    used = new Set();
  const keyReads = { count: 0 };
  const web = createServer(async (req, res) => {
    const reply = (status, data) =>
      res
        .writeHead(status, { "content-type": "application/json" })
        .end(JSON.stringify(data));
    if (req.url === "/.well-known/playroom-keys.json") keyReads.count++;
    if (req.url === "/.well-known/playroom-keys.json")
      return reply(200, {
        keys: [{ ...publicKey.export({ format: "jwk" }), kid: "test" }],
      });
    if (req.headers.authorization !== "Bearer " + key) return reply(403, {});
    let data = "";
    for await (const chunk of req) data += chunk;
    if (req.url.endsWith("/joined")) {
      const { ticket, game: named } = JSON.parse(data);
      if (used.has(ticket) || named !== game) return reply(403, {});
      used.add(ticket);
      return reply(200, { joined: true });
    }
    reports.push(data);
    const status = resultStatus(reports.length);
    reply(status, status === 200 ? { recorded: true } : {});
  });
  web.listen(0, "127.0.0.1");
  await once(web, "listening");
  const platform = "http://127.0.0.1:" + web.address().port;
  t.after(() => (web.closeAllConnections(), web.close()));

  const { server, host, hub } = await startWorker({
    secrets: setUp ? { [secretName(GAME)]: key } : {},
    vars: { PLATFORM: platform, TEST_LIMITS: limits },
  });
  t.after(() => server.close());

  const allocate = async (change = {}, sign = true) => {
    const body = JSON.stringify({ session, players, release: 1, ...change });
    const stamp = String(Math.floor(Date.now() / 1000));
    const secret = createHmac(
      "sha256",
      createHash("sha256").update(key).digest(),
    )
      .update("playroom.allocate.v1")
      .digest();
    const signature = createHmac("sha256", secret)
      .update(stamp + "." + body)
      .digest("hex");
    const response = await fetch(`http://${host}/${GAME}/allocate`, {
      method: "POST",
      body,
      headers: {
        "x-playroom-timestamp": stamp,
        "x-playroom-signature": "v1=" + (sign ? signature : "0".repeat(64)),
        "idempotency-key": change.session ?? session,
      },
    });
    return response.status;
  };
  const ticket = (
    sub,
    {
      release = 1,
      age = 0,
      recovery = false,
      game: named = game,
      audience = named,
    } = {},
  ) => {
    const iat = Math.floor(Date.now() / 1000) - age;
    return new SignJWT({ game: named, session, release })
      .setProtectedHeader({
        alg: "EdDSA",
        kid: "test",
        typ: recovery ? "playroom-recovery+jwt" : "playroom-launch+jwt",
      })
      .setSubject(sub)
      .setAudience(audience)
      .setIssuer(platform)
      .setIssuedAt(iat)
      .setExpirationTime(iat + (recovery ? 15 : 120))
      .setJti(randomUUID())
      .sign(privateKey);
  };
  /** A connected player. `until(test)` waits for a message that passes. */
  const connect = (first) => {
    const socket = new WebSocket(`ws://${host}/${GAME}`);
    const seen = [],
      waiting = new Set();
    const player = {
      socket,
      seen,
      code: null,
      send: (data) => socket.send(JSON.stringify(data)),
      play: (cell) =>
        player.send({ revision: player.last().revision, move: { cell } }),
      last: () => seen.findLast((m) => m.phase),
      until: (match) =>
        new Promise((ok, no) => {
          const hit = seen.find(match);
          if (hit) return ok(hit);
          const timer = setTimeout(
            () =>
              no(Error("No such message. Saw " + JSON.stringify(seen.at(-1)))),
            9000,
          );
          waiting.add((m) => match(m) && (clearTimeout(timer), ok(m), true));
        }),
      closed: once(socket, "close").then(([code]) => (player.code = code)),
    };
    socket.on("open", () => socket.send(first));
    socket.on("error", () => {});
    socket.on("message", (data) => {
      const m = JSON.parse(data);
      seen.push(m);
      for (const w of waiting) if (w(m)) waiting.delete(w);
    });
    return player;
  };
  const pair = async () => {
    await allocate();
    const both = await Promise.all(
      players.map(async (p) => connect(await ticket(p))),
    );
    await Promise.all(both.map((p) => p.until((m) => m.phase === "playing")));
    return both;
  };
  return {
    players,
    session,
    reports,
    keyReads,
    used,
    allocate,
    ticket,
    connect,
    pair,
    host,
    /** Clears the object's memory, as Cloudflare does between messages. Connections stay. */
    sleep: () =>
      hub.evictDurableObject("MatchHub", {
        name: "all",
        webSockets: "hibernate",
      }),
    /** As when the object moves or crashes: memory and connections are gone. */
    restart: () =>
      hub.evictDurableObject("MatchHub", { name: "all", webSockets: "close" }),
    stored: async () => {
      const sql = await hub.getDurableObjectStorage("MatchHub", {
        name: "all",
      });
      return (await sql.exec("SELECT data FROM matches")).map((row) =>
        JSON.parse(row.data),
      );
    },
  };
}
