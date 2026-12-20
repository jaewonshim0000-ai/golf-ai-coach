/**
 * Serves mobile/www the way the phone shells do, for trying the app in a
 * browser: a file when the address names one, else the root index.html,
 * whatever the address (Capacitor serves any address without an extension
 * that way).
 *
 *   node scripts/serve-app.mjs [port]
 */
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const WWW = fileURLToPath(new URL("../mobile/www", import.meta.url));
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".txt": "text/x-component", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".woff2": "font/woff2", ".wasm": "application/wasm", ".task": "application/octet-stream" };
const port = Number(process.argv[2] ?? 4100);

createServer(async (request, response) => {
  const path = decodeURIComponent(new URL(request.url ?? "/", "http://x").pathname);
  const file = extname(path) ? normalize(join(WWW, path)) : join(WWW, "index.html");
  if (!file.startsWith(WWW)) return response.writeHead(403).end();
  try {
    const body = await readFile(file);
    response.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" }).end(body);
  } catch {
    response.writeHead(404).end("Not found");
  }
}).listen(port, () => console.log(`Phone app screens on http://localhost:${port}`));
