// node shoot.mjs <outDir> <width> <height> <scale> name=url[@@Heading] ...  (needs Chrome on :9333)
// Store screenshots: 402 874 3 gives 1206 x 2622, App Store Connect's size for iPhones with a 15.9 cm display.
// "@@Heading" scrolls that h2/h3 to the top. The demo player's banner and Next's dev badge are removed.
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
await send("Emulation.setDeviceMetricsOverride", { width: +w, height: +h, deviceScaleFactor: +scale, mobile: +w < 600 });
for (const shot of shots) {
  const [name, rest] = shot.split(/=(.*)/);
  const [url, heading] = rest.split("@@");
  await send("Page.navigate", { url });
  await sleep(6000);
  await send("Runtime.evaluate", {
    expression: `document.querySelectorAll('nextjs-portal').forEach(e => e.remove());
      [...document.querySelectorAll('strong')].filter(e => e.textContent === 'Demo.').forEach(e => e.closest('div.relative')?.remove());
      ${heading ? `[...document.querySelectorAll('h2,h3')].find(h => h.textContent.startsWith(${JSON.stringify(heading)}))?.scrollIntoView(); window.scrollBy(0, -24);` : ""}`,
  });
  await sleep(300);
  const { data } = await send("Page.captureScreenshot", { format: "png" });
  writeFileSync(`${outDir}/${name}.png`, Buffer.from(data, "base64"));
  console.log("saved", name);
}
ws.close();
