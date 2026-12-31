// A page that the browser has stopped reads nothing, but its connection is still there. What does the server keep for it, and is all right when it wakes up?
//   MODULES=<folder with ws> node stopped.mjs [megabytes] [folder of an app with server.js]    RUN=/path/bun: another program than node. START="run -A server.js": what comes behind it
// The page is a program with the real sync(), and it is stopped with SIGSTOP. Another one writes meanwhile.
import { fork, spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const [, me, megabytes = "30", app] = process.argv, wait = (ms) => new Promise((later) => setTimeout(later, ms));
if (process.env.PART === "server") {
  const { WebSocketServer } = createRequire((process.env.MODULES ?? process.cwd()) + "/package.json")("ws");
  const { store } = await import("../../../dist/index.js"), { serve } = await import("../../../dist/live-server.js"), list = store({ todos: [] }), http = createServer();
  new WebSocketServer({ server: http }).on("connection", (socket) => serve(list, socket));
  http.listen(process.env.PORT);
} else if (process.env.PART === "page") {
  const { store } = await import("../../../dist/index.js"), { sync } = await import("../../../dist/live.js"), list = store({ todos: [] });
  let dials = 0;
  const link = sync(list, () => (dials++, new WebSocket(`ws://localhost:${process.env.PORT}/live`)));
  process.on("message", ({ write, from }) => {
    for (let i = 0; i < (write ?? 0); i++) {
      if (list.todos.length < 100) list.todos.push({ id: "t" + i, text: "", done: false });
      else list.todos[(from + i) % 100].text = from + i + " " + "x".repeat(1000);
    }
    setTimeout(() => process.send({ dials, open: link.open, waiting: link.waiting, data: JSON.stringify(list) }));
  });
} else {
  const port = 20000 + Math.floor(Math.random() * 20000), folder = mkdtempSync(join(tmpdir(), "jods-stopped-")), env = { ...process.env, PORT: port, DATA: folder }, path = fileURLToPath(import.meta.url), all = [];
  process.on("exit", () => (all.forEach((child) => (child.kill("SIGCONT"), child.kill())), rmSync(folder, { recursive: true, force: true })));
  const server = app ? spawn(process.env.RUN ?? process.execPath, (process.env.START ?? "server.js").split(" "), { cwd: app, env, stdio: "ignore" }) : fork(path, [], { env: { ...env, PART: "server" } });
  all.push(server);
  await wait(1500);
  const page = () => { const child = fork(path, [], { env: { ...env, PART: "page" } }); all.push(child); return child; };
  const ask = (child, message = {}) => new Promise((yes) => { child.once("message", yes); child.send(message); });
  const memory = () => +/VmRSS:\s+(\d+)/.exec(readFileSync(`/proc/${server.pid}/status`, "utf8"))[1] / 1024;
  const sleeper = page(), writer = page(), other = page();
  await wait(1500);
  await ask(writer, { write: 100, from: 0 });
  await wait(500);
  const before = memory(), was = await ask(sleeper);
  sleeper.kill("SIGSTOP");
  let most = 0;
  // Each round 100 texts of 1 kB, in one message of 100 kB
  for (let i = 1; i <= megabytes * 10; i++) {
    await ask(writer, { write: 100, from: i * 100 });
    await wait(20);
    most = Math.max(most, memory());
  }
  await wait(1000);
  const [a, b] = [await ask(writer), await ask(other)];
  sleeper.kill("SIGCONT");
  const began = performance.now();
  let c = await ask(sleeper);
  while (c.data !== a.data && performance.now() - began < 40_000) {
    await wait(100);
    c = await ask(sleeper);
  }
  console.log(`${megabytes} MB of changes: the server had up to ${Math.round(most - before)} MB more. The page that slept has ${c.data === a.data ? `all after ${((performance.now() - began) / 1000).toFixed(1)} s` : "NOT the same"}, with ${c.dials - was.dials} new connections. The other one: ${b.data === a.data ? "the same" : "NOT the same"}, ${b.dials} connection`);
  process.exit(c.data === a.data && b.data === a.data ? 0 : 1);
}
