// Tiny dependency-free server for hosting CloudNotes outside Azure (for example on ByteXL Nimbus).
//   npm install && npm run build && node nimbus/server.mjs
// It serves the built site from dist/client and passes every /api/* request on to the CloudNotes
// API that runs on Azure Static Web Apps, so accounts, notes and reminders keep working.
// Environment: PORT (default 3000), UPSTREAM (default: the CloudNotes Azure site).
import http from "node:http";
import https from "node:https";
import { createReadStream, existsSync, statSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(fileURLToPath(new URL("../dist/client", import.meta.url)));
const PORT = Number(process.env.PORT) || 3000;
const UPSTREAM = new URL(process.env.UPSTREAM || "https://victorious-bush-09b4ccd00.6.azurestaticapps.net");

const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp",
  ".ico": "image/x-icon", ".woff": "font/woff", ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8",
  ".webmanifest": "application/manifest+json", ".map": "application/json",
};
const HOP = new Set(["connection", "keep-alive", "proxy-authenticate", "proxy-authorization", "te", "trailer", "transfer-encoding", "upgrade", "host"]);

function proxy(req, res) {
  const headers = Object.fromEntries(Object.entries(req.headers).filter(([k]) => !HOP.has(k)));
  headers.host = UPSTREAM.host;
  const client = UPSTREAM.protocol === "http:" ? http : https;
  const up = client.request(
    { hostname: UPSTREAM.hostname, port: UPSTREAM.port || undefined, path: req.url, method: req.method, headers },
    (response) => {
      const out = Object.fromEntries(Object.entries(response.headers).filter(([k]) => !HOP.has(k)));
      res.writeHead(response.statusCode || 502, out);
      response.pipe(res);
    },
  );
  up.on("error", () => {
    if (!res.headersSent) res.writeHead(502, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: "The CloudNotes API could not be reached." }));
  });
  req.pipe(up);
}

function serveFile(res, file, cache) {
  res.writeHead(200, {
    "content-type": TYPES[extname(file).toLowerCase()] || "application/octet-stream",
    "content-length": statSync(file).size,
    "cache-control": cache,
    "x-content-type-options": "nosniff",
  });
  createReadStream(file).pipe(res);
}

http
  .createServer((req, res) => {
    const url = new URL(req.url || "/", "http://localhost");
    if (url.pathname === "/api" || url.pathname.startsWith("/api/")) return proxy(req, res);
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.writeHead(405);
      return res.end();
    }
    let path;
    try {
      path = decodeURIComponent(url.pathname);
    } catch {
      res.writeHead(400);
      return res.end();
    }
    const file = normalize(join(ROOT, path));
    if (file.startsWith(ROOT) && existsSync(file) && statSync(file).isFile()) {
      return serveFile(res, file, path.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "no-cache");
    }
    // Any other address is a page of the single-page app.
    const index = join(ROOT, "index.html");
    if (!existsSync(index)) {
      res.writeHead(500, { "content-type": "text/plain" });
      return res.end("The site is not built yet. Run: npm run build");
    }
    serveFile(res, index, "no-cache");
  })
  .listen(PORT, "0.0.0.0", () => console.log(`CloudNotes running on port ${PORT}, API → ${UPSTREAM.origin}`));
