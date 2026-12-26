// Lets Playroom's local test tool (npm run simulate) run Dabu against this server.
// The tool wants a Node server with its own paths, so this passes everything on to the worker.
import { createServer } from "node:http";
import { WebSocket, WebSocketServer } from "ws";
import { startWorker } from "./test/fixture.js";

const OVER = ["recorded", "unconfirmed", "expired", "abandoned", "failed"];

export function createRace({ platform, key, joinMs }) {
  const worker = startWorker({
    secrets: { DABU_SERVER_KEY: key },
    vars: { PLATFORM: platform, TEST_LIMITS: { joinMs } },
  });
  const ended = new Set();
  const server = createServer(async (req, res) => {
    const { host } = await worker;
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const path = { "/allocate": "/dabu/allocate", "/race/playroom/health": "/dabu/playroom/health" }[req.url] ?? "/";
    const headers = Object.fromEntries(Object.entries(req.headers).filter(([name]) => /^(x-playroom-|idempotency-key)/.test(name)));
    const response = await fetch(`http://${host}${path}`, {
      method: req.method, headers, body: req.method === "POST" ? Buffer.concat(chunks) : undefined,
    });
    res.writeHead(response.status).end(await response.text());
  });
  const players = new WebSocketServer({ noServer: true });
  server.on("upgrade", async (req, socket, head) => {
    if (req.url !== "/race") return socket.destroy();
    const { host } = await worker;
    players.handleUpgrade(req, socket, head, (player) => {
      const match = new WebSocket(`ws://${host}/dabu`);
      const early = [];
      let session;
      match.on("open", () => early.splice(0).forEach((text) => match.send(text)));
      player.on("message", (data) => (match.readyState === WebSocket.OPEN ? match.send(String(data)) : early.push(String(data))));
      match.on("message", (data) => {
        player.send(String(data));
        const message = JSON.parse(data);
        session ??= message.resume?.split(".")[0];
        if (!OVER.includes(message.phase) || ended.has(session)) return;
        ended.add(session);
        server.emit("roundEnded", session, message.phase);
      });
      const close = (to) => (code) => (code === 1000 || code === 1008 ? to.close(code) : to.terminate());
      player.on("close", close(match)).on("error", () => match.terminate());
      match.on("close", close(player)).on("error", () => player.terminate());
    });
  });
  server.on("close", () => void worker.then((w) => w.server.close()));
  return server;
}
