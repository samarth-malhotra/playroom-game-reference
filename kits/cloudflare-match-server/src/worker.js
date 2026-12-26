// The match server's front door. Each game lives under its own path:
//   GET  /<game>/playroom/health   Playroom's check
//   POST /<game>/allocate          Playroom reserves a match
//   WS   /<game>                   players
import { games } from "../games/index.js";
import { settings } from "./settings.js";

export { MatchHub } from "./hub.js";

const answer = (status) => new Response(null, { status });

const worker = {
  fetch(request, env) {
    const [, game, ...rest] = new URL(request.url).pathname.split("/");
    const action = rest.join("/");
    if (!Object.hasOwn(games, game)) return answer(404);
    const ready = settings(env, game) !== null;
    if (request.method === "GET" && action === "playroom/health")
      return Response.json(
        ready ? { ok: true } : { ok: false, error: "not_set_up" },
        { status: ready ? 200 : 503 },
      );
    const allocate = request.method === "POST" && action === "allocate";
    const player =
      action === "" &&
      !rest.length &&
      request.headers.get("upgrade")?.toLowerCase() === "websocket";
    if (!allocate && !player) return answer(404);
    if (!ready) return answer(503);
    // One object holds every match. It starts near whoever uses it first.
    return env.MATCHES.get(env.MATCHES.idFromName("all")).fetch(request);
  },
};

export default worker;
