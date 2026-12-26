// Disposable loopback platform for developing the bundled Lantern Dash game.
import { createServer } from "node:http";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { hostExport } from "./export-host.js";
import { localNetwork } from "./network.js";
import { pathToFileURL } from "node:url";
import { fixture } from "./fixture.js";

const count = Number(process.argv[2] ?? 2);
if (![2, 3, 4].includes(count)) throw Error("Choose 2, 3 or 4 players.");
const files = new Map();
for (const [name, type] of [
  ["index.html", "text/html"],
  ["night.css", "text/css"],
  ["game.js", "text/javascript"],
]) {
  files.set("/" + name, [
    type,
    await readFile(new URL("../lantern-dash/" + name, import.meta.url)),
  ]);
}
files.set("/playground", [
  "text/html",
  await readFile(new URL("./playground.html", import.meta.url)),
]);
files.set("/frame-sizes.js", [
  "text/javascript",
  await readFile(new URL("./frame-sizes.js", import.meta.url)),
]);
for (const file of ["index.html", "game.js"]) {
  files.set("/sample/" + file, [
    file.endsWith(".js") ? "text/javascript" : "text/html",
    await readFile(new URL("../sdk-sample/" + file, import.meta.url)),
  ]);
}
const bundled = new URL("./sdk-source.js", import.meta.url);
const { installPlayroom, sdkLimits } = await import(bundled.href).catch(
  async (error) => {
    if (error.code !== "ERR_MODULE_NOT_FOUND") throw error;
    const { installPlayroom } =
      await import("../../apps/web/lib/sdk/install.ts");
    const { sdkLimits } =
      await import("../../apps/web/lib/config/request-limits.ts");
    return { installPlayroom, sdkLimits };
  },
);
const customServer = process.argv[4]
  ? (await import(pathToFileURL(process.argv[4]).href)).createRace
  : undefined;
if (process.argv[4] && typeof customServer !== "function")
  throw Error("The trusted server module must export createRace.");
let gameUrl = "/index.html";
const cleanup = [];
const race = await fixture(
  { after: (fn) => cleanup.push(fn) },
  count,
  1600,
  60000,
  false,
  customServer,
);
const seats = new Map(
  race.players.map((id, i) => [
    "/" + randomUUID(),
    { id, name: "Player " + (i + 1) },
  ]),
);
let origin;
const server = createServer(async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Referrer-Policy", "no-referrer");
  if (req.headers.host !== new URL(origin).host)
    return res.writeHead(403).end();
  if (
    req.method === "POST" &&
    req.headers.origin === origin &&
    req.url.endsWith("/interrupt") &&
    seats.has(req.url.slice(0, -10))
  ) {
    race.interrupt();
    return res.writeHead(204).end();
  }
  if (req.method !== "GET") return res.writeHead(405).end();
  const file = files.get(req.url);
  if (file) return res.writeHead(200, { "Content-Type": file[0] }).end(file[1]);
  if (req.url === "/sdk/v1/playroom.js")
    return res
      .writeHead(200, { "Content-Type": "text/javascript" })
      .end(simulatorSDK());
  const issue = req.url.endsWith("/session");
  const player = seats.get(issue ? req.url.slice(0, -8) : req.url);
  if (!player) return res.writeHead(404).end();
  res.setHeader("X-Frame-Options", "DENY");
  try {
    await race.openRound();
  } catch {
    return res
      .writeHead(503, { "Content-Type": "text/plain" })
      .end("Could not open a local race. Reload this seat to retry.");
  }
  if (issue) {
    const session = race.session;
    const recovery = race.used.size === count;
    const ticket = await race.ticket(player.id, 1, undefined, recovery);
    return res.writeHead(200, { "Content-Type": "application/json" }).end(
      JSON.stringify({
        ticket,
        game: race.game,
        release: 1,
        recovery,
        serverUrl: "wss://race.invalid/race",
        session,
      }),
    );
  }
  const context = {
    player,
    round: true,
    capabilities: { saves: false },
    room: { members: [...seats.values()] },
  };
  res.writeHead(200, { "Content-Type": "text/html" }).end(`<!doctype html>
<title>${player.name}</title><style>body{margin:0}body{display:flex;flex-direction:column;height:100dvh}iframe{flex:1;min-height:0;width:100%;border:0}</style>
<div><button data-ms="3000">Disconnect for 3 seconds</button>
<button data-ms="18000">Disconnect for 18 seconds</button>
<button data-ms="60000">Disconnect for 60 seconds</button>
<button id="interrupt">Interrupt all seats for 3s</button>
<label>Send delay <select id="delay"><option value="0">None</option><option value="100">100 ms</option><option value="400">400 ms</option></select></label>
<label>Drop sends <select id="loss"><option value="0">None</option><option value="10">10%</option><option value="30">30%</option></select></label>
<button id="refresh">Reload game</button></div>
<script>
function network(){
 document.querySelector("iframe").contentWindow.postMessage({type:"local-network",delay:Number(document.querySelector("#delay").value),loss:Number(document.querySelector("#loss").value)},"*");
}
document.addEventListener("change",network);
document.addEventListener("click",event=>{
 if(event.target.id==="interrupt")fetch(location.pathname+"/interrupt",{method:"POST"});
 const frame=document.querySelector("iframe");
 if(event.target.id==="refresh") frame.src=frame.src;
 if(event.target.dataset.ms)frame.contentWindow.postMessage({type:"local-outage",ms:Number(event.target.dataset.ms)},"*");
});
addEventListener("message",event=>{
 if(event.source!==document.querySelector("iframe").contentWindow || event.data?.type!=="hello")return;
 network();
 const channel=new MessageChannel();
 channel.port1.onmessage=async({data})=>{
   if(!data.id)return;
   if(data.op==="session"){
     try{
       const response=await fetch(location.pathname+"/session",{cache:"no-store"});
       if(response.ok){
         const result=await response.json();
         channel.port1.postMessage({id:data.id,ok:true,result});
         return;
       }
     }catch{}
   }
   channel.port1.postMessage({id:data.id,ok:false,error:"unavailable"});
 };
 event.source.postMessage({type:"welcome",playroom:1,context:${JSON.stringify(context)}},"*",[channel.port2]);
});
</script><iframe sandbox="allow-scripts" src="${gameUrl}"></iframe><script src="/frame-sizes.js" type="module"></script>`);
});
server.listen(0, "127.0.0.1");
await once(server, "listening");
origin = "http://127.0.0.1:" + server.address().port;
function simulatorSDK() {
  return (
    "(" +
    localNetwork.toString() +
    ")(" +
    JSON.stringify(origin) +
    "," +
    JSON.stringify(race.url) +
    ");(" +
    installPlayroom.toString() +
    ")(window," +
    JSON.stringify([origin]) +
    "," +
    JSON.stringify(sdkLimits) +
    ");"
  );
}
if (process.argv[3]) {
  const game = await hostExport(process.argv[3], origin, simulatorSDK());
  gameUrl = game.url;
  cleanup.push(game.close);
  const [type, html] = files.get("/playground");
  files.set("/playground", [
    type,
    html.toString().replace("/sample/index.html", game.url),
  ]);
}
console.log("SDK playground", origin + "/playground");

for (const [path, seat] of seats) console.log(seat.name, origin + path);
console.log(
  "Open the first seat to start the 60-second join window. Reload all seats after a race to play again. Press Ctrl+C to stop.",
);
process.once("SIGINT", () => {
  server.close();
  for (const close of cleanup) close();
  process.exit(0);
});
