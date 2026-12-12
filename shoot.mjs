// Take the 4 Fog Lantern Maze screenshots; fail on console errors / external requests.
import { createRequire } from "node:module";
import { statSync } from "node:fs";
const require = createRequire(import.meta.url);
const { chromium } = require("/opt/hatch/skills/spaces/ts-runtime/dist/node_modules/playwright-core");
const DIR = "/home/hatch/workspace/makefun/maze-game";
const browser = await chromium.launch({
  executablePath: "/opt/meta-chromium/chrome",
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--force-device-scale-factor=1",
    "--disable-features=LocalNetworkAccessChecks", "--allow-file-access-from-files",
    "--hatch-webgl-allowed-domains-file=/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt",
    "--hatch-webgl-allowed-domains-sha256=8097045f0459c96c4cdc76e3a1af4e0f43f640b4b59c43d6db35e3641c0264c6"],
});
const shots = [
  ["1-cover.jpg", "?shot=cover&seed=20261212", 1280, 800],
  ["2-map.jpg", "?shot=map&seed=20261212", 1280, 800],
  ["3-tools.jpg", "?shot=tools&seed=20261212", 1280, 800],
  ["4-phone.jpg", "?shot=phone&seed=20261212", 390, 844],
];
let failed = false;
for (const [name, query, w, h] of shots) {
  const errors = [], requests = [];
  const context = await browser.newContext({ viewport: { width: w, height: h } });
  const page = await context.newPage();
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => { const u = r.url(); if (!u.startsWith("data:") && !u.startsWith("file://")) requests.push(u); });
  await page.goto("file://" + DIR + "/game/index.html" + query, { waitUntil: "load" });
  await page.waitForTimeout(700);
  const state = await page.evaluate(() => {
    const g = window.__game;
    return { screen: g.screen, moves: g.moves, explored: g.exploredPct(), keys: g.keysHeld,
      exit: g.maze.exit, player: { x: g.player.x, y: g.player.y }, doors: g.maze.doors.length };
  });
  await page.screenshot({ path: DIR + "/screenshots/" + name, type: "jpeg", quality: 82 });
  const size = statSync(DIR + "/screenshots/" + name).size;
  console.log(name, size, "bytes", JSON.stringify(state), "errors:", errors, "external:", requests);
  if (errors.length || requests.length || size > 262144) failed = true;
  await context.close();
}
// Playability smoke test: start, move with keys, open map.
{
  const errors = [];
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("file://" + DIR + "/game/index.html", { waitUntil: "load" });
  await page.waitForTimeout(300);
  await page.keyboard.press("Enter");
  for (const k of ["ArrowRight", "ArrowDown", "ArrowRight", "ArrowDown", "KeyD", "KeyS"]) {
    await page.keyboard.press(k); await page.waitForTimeout(220);
  }
  await page.keyboard.press("KeyM"); await page.waitForTimeout(200);
  const state = await page.evaluate(() => ({ screen: window.__game.screen, moves: window.__game.moves }));
  console.log("smoke", JSON.stringify(state), "errors:", errors);
  if (errors.length || state.moves === 0) failed = true;
  await context.close();
}
await browser.close();
if (failed) process.exit(1);
console.log("ALL SHOTS OK");
