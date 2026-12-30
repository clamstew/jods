// node experiments/seven/run/offline.mjs: does the page open while its server is off? In Chromium, or with BROWSER and AT as in ../browser.mjs
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { launch } from "../browser.mjs";

const cwd = fileURLToPath(new URL(".", import.meta.url)), data = mkdtempSync(join(tmpdir(), "jods-offline-"));
let port = "0", child, wrong = 0;
const start = () => new Promise((yes) => {
  child = spawn(process.execPath, ["../../../bin/jods.mjs", "todo-app.js", "--port", port, "--data", data], { cwd, env: { ...process.env, NODE_ENV: "production" }, stdio: ["ignore", "pipe", "inherit"] });
  child.stdout.once("data", (text) => ([, port] = /localhost:(\d+)/.exec(text), yes()));
});
await start();
const browser = await launch(), person = async (context) => {
  const page = await context.newPage(), open = (path = "/") => page.goto(`http://localhost:${port}${path}`).then(() => page.waitForSelector("form"));
  const add = async (text) => (await page.fill("form input", text), page.press("form input", "Enter"));
  const sees = async (what, ...texts) => {
    const list = () => page.locator("li input:not([type=checkbox])").evaluateAll((all) => all.map((one) => one.value).join());
    for (const end = Date.now() + 8000; (await list()) !== texts.join() && Date.now() < end;) await page.waitForTimeout(50);
    const right = (await list()) === texts.join();
    if (!right) wrong++;
    console.log(right ? "ok  " : "FAIL", what, right ? "" : await list());
  };
  return { page, open, add, sees };
};
const phone = await browser.newContext(), ann = await person(phone);
await ann.open();
await ann.add("Milk");
await ann.page.evaluate(() => navigator.serviceWorker.ready.then(() => {}));
await ann.page.waitForTimeout(300);
child.kill("SIGKILL");
await new Promise((yes) => child.once("exit", yes));

await ann.page.reload();
await ann.sees("the page opens again without its server", "Milk");
await ann.add("Bread");
const tab = await person(phone);
await tab.open();
await tab.sees("in a new tab too, with what was written since", "Milk", "Bread");
await tab.open("/somewhere/else");
await tab.sees("and at an address where nobody was before", "Milk", "Bread");

await start();
const ben = await person(await browser.newContext());
await ben.open();
await ben.sees("the server is back: somebody else gets what was written without it", "Milk", "Bread");
await browser.close();
child.kill();
rmSync(data, { recursive: true, force: true });
console.log(wrong ? `${wrong} wrong` : "All right");
process.exit(wrong ? 1 : 0);
