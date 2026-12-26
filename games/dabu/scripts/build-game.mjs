// Builds the game into dist/game and packs dist/dabu.zip for upload to Playroom.
import { cpSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { zipSync } from "fflate";

const path = (name) => fileURLToPath(new URL("../" + name, import.meta.url));
rmSync(path("dist"), { recursive: true, force: true });
mkdirSync(path("dist/game"), { recursive: true });
await build({
  entryPoints: [path("game/src/main.js")],
  outfile: path("dist/game/game.js"),
  bundle: true, minify: true, format: "iife", target: "es2022",
});
await build({ entryPoints: [path("game/style.css")], outfile: path("dist/game/style.css"), minify: true, external: ["*.woff2"], bundle: true });
const copies = { "game/index.html": "index.html", "game/yatra.woff2": "yatra.woff2", "game/anek.woff2": "anek.woff2", "data/words.bin": "words.bin", "data/common.bin": "common.bin", "NOTICE": "NOTICE.txt" };
for (const [from, to] of Object.entries(copies)) cpSync(path(from), path("dist/game/" + to));
const files = ["game.js", "style.css", ...Object.values(copies)];
writeFileSync(path("dist/dabu.zip"), zipSync(Object.fromEntries(files.map((f) => [f, readFileSync(path("dist/game/" + f))]))));

console.log("dist/dabu.zip", Math.round(statSync(path("dist/dabu.zip")).size / 1024), "KB");
