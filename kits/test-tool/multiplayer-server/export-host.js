import { createServer } from "node:http";
import { once } from "node:events";
import { realpath, stat } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { extname, join, sep } from "node:path";
import { pipeline } from "node:stream/promises";

const types = new Map(
  Object.entries({
    html: "text/html",
    js: "text/javascript",
    mjs: "text/javascript",
    css: "text/css",
    json: "application/json",
    wasm: "application/wasm",
    pck: "application/octet-stream",
    data: "application/octet-stream",
    bin: "application/octet-stream",
    bundle: "application/octet-stream",
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    webp: "image/webp",
    svg: "image/svg+xml",
    gif: "image/gif",
    ico: "image/x-icon",
    avif: "image/avif",
    ogg: "audio/ogg",
    mp3: "audio/mpeg",
    wav: "audio/wav",
    m4a: "audio/mp4",
    mp4: "video/mp4",
    webm: "video/webm",
    woff: "font/woff",
    woff2: "font/woff2",
    ttf: "font/ttf",
    otf: "font/otf",
    glb: "model/gltf-binary",
    gltf: "model/gltf+json",
    atlas: "text/plain",
    txt: "text/plain",
    xml: "application/xml",
    webmanifest: "application/manifest+json",
  }),
);

// Serve a trusted, public export directory on a separate loopback origin.
export async function hostExport(directory, parentOrigin, sdk) {
  const root = await realpath(directory);
  async function asset(path) {
    const parts = path.slice(1).split("/");
    if (
      parts.some(
        (part) =>
          !part ||
          part.startsWith(".") ||
          part.includes("\\") ||
          part.includes(":"),
      )
    )
      return;
    const file = join(root, ...parts);
    if ((await realpath(file)) !== file || !file.startsWith(root + sep)) return;
    if (!(await stat(file)).isFile()) return;
    return file;
  }
  if (!(await asset("/index.html").catch(() => null)))
    throw Error("Choose a Web export folder with index.html at its root.");
  let origin;
  const server = createServer(async (req, res) => {
    if (
      req.headers.host !== new URL(origin).host ||
      !["GET", "HEAD"].includes(req.method)
    )
      return res.writeHead(403).end();
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Access-Control-Allow-Origin", "null");
    res.setHeader("Content-Security-Policy", "frame-ancestors " + parentOrigin);
    try {
      const path = decodeURIComponent(new URL(req.url, origin).pathname);
      if (path === "/sdk/v1/playroom.js")
        return res
          .writeHead(200, { "Content-Type": "text/javascript" })
          .end(sdk);
      const encoding = path.endsWith(".gz")
        ? "gzip"
        : path.endsWith(".br")
          ? "br"
          : null;
      const type = types.get(
        extname(encoding ? path.slice(0, -3) : path)
          .slice(1)
          .toLowerCase(),
      );
      const file = type && (await asset(path));
      if (!file) return res.writeHead(404).end();
      res.setHeader("Content-Type", type);
      if (encoding) res.setHeader("Content-Encoding", encoding);
      if (req.method === "HEAD") return res.end();
      await pipeline(createReadStream(file), res);
    } catch {
      if (!res.headersSent && !res.destroyed) res.writeHead(404).end();
      else res.destroy();
    }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  origin = "http://127.0.0.1:" + server.address().port;
  return { url: origin + "/index.html", close: () => server.close() };
}
