// node shoot.mjs <outDir> <width> <height> <scale> name=url ...  (needs Chrome on :9333)
const [, , outDir, w, h, scale, ...shots] = process.argv;
import { writeFileSync } from "node:fs";
const target = await fetch("http://127.0.0.1:9333/json/new?about:blank", { method: "PUT" }).then((r) => r.json());
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const waiting = new Map();
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && waiting.has(m.id)) waiting.get(m.id)(m.result ?? m.error), waiting.delete(m.id);
};
const send = (method, params = {}) => new Promise((r) => (waiting.set(++id, r), ws.send(JSON.stringify({ id, method, params }))));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await send("Emulation.setDefaultBackgroundColorOverride", { color: { r: 0, g: 0, b: 0, a: 0 } });
await send("Emulation.setDeviceMetricsOverride", { width: +w, height: +h, deviceScaleFactor: +scale, mobile: +w < 600 });
for (const shot of shots) {
  const [name, url] = shot.split(/=(.*)/);
  await send("Page.navigate", { url });
  await sleep(url.startsWith("file:") ? 1500 : 6000);
  await send("Runtime.evaluate", { expression: "document.querySelectorAll('nextjs-portal').forEach(e => e.remove())" });
  await sleep(300);
  const { data } = await send("Page.captureScreenshot", { format: "png" });
  writeFileSync(`${outDir}/${name}.png`, Buffer.from(data, "base64"));
  console.log("saved", name);
}
ws.close();
