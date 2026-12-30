// A long outage, in a real browser: how long after the server is back does the page say "online"?
// node away.mjs <folder of an app> [seconds without a server, 120] [port, 4900]
// The app is one of ./apps, built as task.md says: `node server.js` with PORT and DATA.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

const { chromium } = createRequire(import.meta.url)("playwright");
const [folder, seconds = 120, port = 4900] = process.argv.slice(2);
if (!folder) throw new Error("node away.mjs <folder of an app> [seconds] [port]");
const url = `http://localhost:${port}/`, data = mkdtempSync(join(tmpdir(), "away-"));
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let server;
async function start() {
  server = spawn("node", ["server.js"], { cwd: folder, env: { ...process.env, PORT: String(port), DATA: data }, stdio: "ignore" });
  for (let n = 0; n < 200; n++) {
    if (await fetch(url).then((answer) => answer.ok, () => false)) return;
    await wait(50);
  }
  throw new Error("The server does not answer.");
}

let browser;
try {
  await start();
  browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto(url);
  const says = (text) => page.waitForFunction((want) => document.querySelector("#status").textContent === want, text, { timeout: 60_000 });
  await says("online");
  server.kill("SIGKILL");
  await says("offline");
  await wait(seconds * 1000);
  await start();
  const back = Date.now();
  await says("online");
  console.log(`${seconds} s without a server. The page says online ${((Date.now() - back) / 1000).toFixed(1)} s after it is back.`);
} finally {
  await browser?.close();
  server?.kill("SIGKILL");
  rmSync(data, { recursive: true, force: true });
}
