// minimal Node host for the built worker bundle: static files from .output/public, everything else to worker.fetch
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { Readable } from "node:stream";
const root = "D:/store generator/frontend/.output";
const mod = await import("file:///" + root + "/server/index.mjs");
const worker = mod.default;
const types = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".webp": "image/webp", ".ico": "image/x-icon", ".webmanifest": "application/manifest+json" };
import zlib from "node:zlib";
http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost:8082");
  const file = path.join(root, "public", decodeURIComponent(url.pathname));
  if (url.pathname !== "/" && fs.existsSync(file) && fs.statSync(file).isFile()) {
    const ext = path.extname(file); const raw = fs.readFileSync(file);
    const gz = /gzip/.test(req.headers["accept-encoding"] || "") && /\.(js|css|svg|json)$/.test(ext);
    res.writeHead(200, { "content-type": types[ext] || "application/octet-stream", "cache-control": "public, max-age=31536000, immutable", ...(gz ? { "content-encoding": "gzip" } : {}) });
    return res.end(gz ? zlib.gzipSync(raw) : raw);
  }
  try {
    const r = await worker.fetch(new Request(url, { method: req.method, headers: req.headers }), {}, { waitUntil() {} });
    const body = Buffer.from(await r.arrayBuffer());
    const h = Object.fromEntries(r.headers); 
    const gz = /gzip/.test(req.headers["accept-encoding"] || "") && /html|json/.test(h["content-type"] || "");
    res.writeHead(r.status, { ...h, ...(gz ? { "content-encoding": "gzip" } : {}) }); res.end(gz ? zlib.gzipSync(body) : body);
  } catch (e) { res.writeHead(500); res.end(String(e)); }
}).listen(8082, () => console.log("listening 8082"));

