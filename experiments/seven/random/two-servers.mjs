// The new version of a server starts while the old one still runs, and both use the same file. Is anything lost?
//   MODULES=<folder with ws> node two-servers.mjs [rounds]
// Real programs: two servers, and three pages with the real sync(). Who connects comes to the newest server. The old one is ended after a while
import { fork } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const [, , rounds = 3] = process.argv, wait = (ms) => new Promise((later) => setTimeout(later, ms));
if (process.env.PART === "server") {
  const { WebSocketServer } = createRequire((process.env.MODULES ?? process.cwd()) + "/package.json")("ws");
  const { store } = await import("../../../dist/index.js"), { persist, serve } = await import("../../../dist/live-server.js"), list = store({ todos: [] }), http = createServer();
  persist(list, process.env.FILE);
  new WebSocketServer({ server: http }).on("connection", (socket) => serve(list, socket));
  process.on("message", () => process.send(JSON.stringify(list)));
  http.listen(process.env.PORT, () => process.send("ready"));
} else if (process.env.PART === "page") {
  const { store } = await import("../../../dist/index.js"), { sync } = await import("../../../dist/live.js"), list = store({ todos: [] }), made = [];
  let port = process.env.PORT, dials = 0;
  const link = sync(list, () => (dials++, new WebSocket(`ws://localhost:${port}/live`)));
  let timer;
  process.on("message", (message) => {
    if (message.port) port = message.port;
    if (message.write) timer = setInterval(() => {
      const id = process.env.NAME + "-" + made.length;
      made.push(id);
      list.todos.push({ id, text: "Task " + id, done: false });
    }, 5);
    if (message.end) clearInterval(timer);
    process.send({ made, dials, open: link.open, waiting: link.waiting, data: JSON.stringify(list) });
  });
  process.send("ready");
} else {
  const path = fileURLToPath(import.meta.url), all = [], ask = (child, message = {}) => new Promise((yes) => { child.once("message", yes); child.send(message); });
  const begin = async (env, silent) => { const child = fork(path, [], { env: { ...process.env, ...env }, silent }); all.push(child); child.said = ""; child.stderr?.on("data", (text) => (child.said += text)); child.over = new Promise((yes) => child.on("exit", (code) => yes((child.code = code ?? "ended")))); await new Promise((yes) => child.once("message", yes)); return child; };
  let folder, fails = 0;
  process.on("exit", () => (all.forEach((child) => child.kill()), folder && rmSync(folder, { recursive: true, force: true })));
  for (let round = 1; round <= rounds; round++) {
    folder = mkdtempSync(join(tmpdir(), "jods-two-"));
    const FILE = join(folder, "list.jsonl"), PORT = 20000 + Math.floor(Math.random() * 20000);
    const old = await begin({ PART: "server", PORT, FILE }, true), pages = [];
    for (const NAME of ["a", "b", "c"]) pages.push(await begin({ PART: "page", PORT, NAME }));
    await wait(300);
    for (const page of pages) await ask(page, { write: true });
    await wait(500);
    // The new version starts. From here on everybody who connects comes to it
    const next = await begin({ PART: "server", PORT: PORT + 1, FILE }, true);
    for (const page of pages) await ask(page, { port: PORT + 1 });
    await wait(1500);
    const alive = old.code === undefined, why = old.said.split("\n").find((line) => line.includes("[jods]"));
    old.kill();
    await wait(1500);
    for (const page of pages) await ask(page, { end: true });
    await wait(3000);
    const made = [], data = await ask(next);
    let same = true;
    for (const page of pages) {
      const said = await ask(page);
      made.push(...said.made);
      same &&= said.data === data && said.open && !said.waiting;
    }
    const there = new Set(JSON.parse(data).todos.map((todo) => todo.id)), lost = made.filter((id) => !there.has(id));
    if (lost.length || !same) fails++;
    console.log(`round ${round}: ${made.length} tasks made, ${lost.length} lost${lost.length ? ` (${lost.slice(0, 5)})` : ""}, all have the same: ${same}. The old server ${alive ? "went on until it was ended" : "ended by itself: " + why}`);
    for (const child of all.splice(0)) child.kill();
    rmSync(folder, { recursive: true, force: true });
  }
  process.exit(fails ? 1 : 0);
}
