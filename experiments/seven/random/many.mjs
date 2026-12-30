// How many people can one small server carry? Real sockets, the server in a process of its own.
//   MODULES=<folder with ws> node many.mjs room <people> [n]  everybody in one room with 1,000 tasks, every tenth (or nth) types four letters a second
//   MODULES=<folder with ws> node many.mjs back <people>      they all come back at the same moment
//   MODULES=<folder with ws> node many.mjs rooms <rooms>      two people in each room, 20 tasks
//   MODULES=<folder with ws> node many.mjs slow [seconds]     one page has stopped, and reads nothing. The others write 1,000 changes a second
//   MODULES=<folder with ws> node many.mjs week [changes]     the file on the server, and how long a start takes. 168,000 is a week with 1,000 in an hour
// The people here speak what a page speaks, but do nothing with what they hear. So it is the server that is measured.
import { fork } from "node:child_process";
import { mkdtempSync, rmSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const { WebSocket, WebSocketServer } = createRequire((process.env.MODULES ?? process.cwd()) + "/package.json")("ws");
const [, me, what, ...rest] = process.argv, wait = (ms) => new Promise((later) => setTimeout(later, ms)), now = () => performance.timeOrigin + performance.now();
const task = (i) => ({ id: "task-" + i, text: "Buy something for the party " + i, done: i % 3 === 0, who: "Pip" });
const path = fileURLToPath(import.meta.url), start = (...args) => fork(path, args.map(String), { execArgv: ["--expose-gc"] });
const ask = (child, message) => new Promise((yes) => { child.once("message", yes); child.send(message); });

// ---- The server
if (what === "server") {
  const { store } = await import("../../../dist/index.js"), { persist, serve } = await import("../../../dist/live-server.js");
  const [folder, rows] = rest, rooms = new Map(), http = createServer(), kept = [];
  const room = (at) => {
    if (!rooms.has(at)) {
      const board = store({ tasks: Array.from({ length: +rows }, (_, i) => task(i)) });
      if (folder !== "none") persist(board, join(folder, at.slice(1) + ".jsonl"));
      rooms.set(at, board);
    }
    return rooms.get(at);
  };
  new WebSocketServer({ server: http }).on("connection", (socket, { url }) => (kept.push(socket), serve(room(url), socket)));
  process.on("message", (message) => {
    if (message === "gc") gc();
    const { user, system } = process.cpuUsage(), { rss, heapUsed } = process.memoryUsage();
    process.send({ cpu: (user + system) / 1000, rss, heapUsed, queued: Math.max(0, ...kept.map((socket) => socket.bufferedAmount)) });
  });
  http.listen(0, () => process.send({ port: http.address().port }));
}

// ---- A part of the people
if (what === "people") {
  const [port, from, to, address, every] = rest, all = [];
  let took = [], heard = 0, bytes = 0, sent = 0, last = 0;
  for (let i = +from; i < +to; i++) {
    const socket = new WebSocket(`ws://localhost:${port}${address.replace("#", Math.floor(i / 2))}`), who = "p" + i;
    all.push(new Promise((ready) => {
      socket.on("open", () => socket.send(JSON.stringify({ hi: " " + who, at: 0 })));
      socket.on("message", (data) => {
        const text = data.toString(), at = /~([\d.]+)~/.exec(text);
        heard++;
        bytes += text.length;
        if (at && !text.includes('"ok"')) took.push(now() - +at[1]);
        ready(socket);
      });
    }).then((socket) => {
      if (+every && i % +every === 0) setTimeout(() => setInterval(() => {
        const n = (last = Math.max(Date.now(), last + 0.001));
        socket.send(JSON.stringify({ ops: [[n, who, ["tasks", ["task-" + (i % 20)], "text"], `Buy something for the party ~${now()}~`]] }));
        sent++;
      }, 250), Math.random() * 250);
      return socket;
    }));
  }
  await Promise.all(all);
  process.send({ ready: now() });
  process.on("message", (message) => {
    const said = { took: took.sort((a, b) => a - b).filter((_, k, { length }) => k % Math.ceil(length / 20000) === 0), heard, bytes, sent };
    took = [];
    heard = bytes = sent = 0;
    if (message === "end") process.exit();
    if (message.write) {
      all[0].then((socket) => {
        for (let k = 0; k < message.write; k++) socket.send(JSON.stringify({ ops: [[(last = Math.max(Date.now(), last + 0.001)), "p" + from, ["tasks", ["task-" + (k % 1000)], "text"], "Buy something for the party, and more of it " + k]] }));
      });
      return;
    }
    process.send(said);
  });
}

// ---- What is measured
const folder = what === "server" || what === "people" ? "" : mkdtempSync(join(tmpdir(), "jods-many-"));
const children = [], begin = async (...args) => { const child = start(...args); children.push(child); return [child, await new Promise((yes) => child.once("message", yes))]; };
process.on("exit", () => (children.forEach((child) => child.kill()), folder && rmSync(folder, { recursive: true, force: true })));
const kB = (n) => Math.round(n / 1024).toLocaleString("en"), at = (list, part) => (list[Math.floor(list.length * part)] ?? NaN).toFixed(1);
const crowd = (port, people, address, every) => Promise.all([0, 1, 2].map((k) => begin("people", port, Math.round((people * k) / 3), Math.round((people * (k + 1)) / 3), address, every)));

if (what === "room") {
  const people = +rest[0], [server, { port }] = await begin("server", folder, 1000), before = await ask(server, "gc");
  const crowds = (await crowd(port, people, "/board", rest[1] ?? 10)).map(([child]) => child);
  await wait(2000);
  const all = () => Promise.all(crowds.map((child) => ask(child, "say")));
  await all();
  const a = await ask(server, "say"), began = now();
  await wait(8000);
  const b = await ask(server, "say"), seconds = (now() - began) / 1000, said = await all(), took = said.flatMap((one) => one.took).sort((x, y) => x - y), sum = (key) => said.reduce((n, one) => n + one[key], 0);
  const c = await ask(server, "gc");
  console.log(`| ${people} | ${Math.round(sum("sent") / seconds)} | ${Math.round(sum("heard") / seconds).toLocaleString("en")} | ${at(took, 0.5)} ms | ${at(took, 0.99)} ms | ${Math.round((b.cpu - a.cpu) / seconds / 10)} % | ${kB((c.rss - before.rss) / people)} kB |`);
}
if (what === "back") {
  const people = +rest[0], [server, { port }] = await begin("server", folder, 1000), a = await ask(server, "gc"), began = now();
  const crowds = await crowd(port, people, "/board", 0), b = await ask(server, "say"), said = await Promise.all(crowds.map(([child]) => ask(child, "say")));
  console.log(`| ${people} | ${Math.round(Math.max(...crowds.map(([, { ready }]) => ready)) - began)} ms with the start of three processes | ${Math.round(b.cpu - a.cpu)} ms | ${kB(said.reduce((n, one) => n + one.bytes, 0) / people)} kB for each |`);
}
if (what === "rooms") {
  const rooms = +rest[0], [server, { port }] = await begin("server", folder, 20), a = await ask(server, "gc");
  await crowd(port, rooms * 2, "/room-#", 0);
  await wait(500);
  const b = await ask(server, "gc");
  console.log(`| ${rooms} | ${kB((b.heapUsed - a.heapUsed) / rooms)} kB | ${kB((b.rss - a.rss) / 1024)} MB in all | ${Math.round(b.cpu - a.cpu)} ms |`);
}
if (what === "slow") {
  const [server, { port }] = await begin("server", folder, 1000), [sleeper] = await begin("people", port, 0, 1, "/board", 0), [writer] = await begin("people", port, 1, 2, "/board", 0), a = await ask(server, "gc");
  sleeper.kill("SIGSTOP"); // like a page that the browser has frozen: the connection is there, and nobody reads
  for (let second = 0; second < +(rest[0] ?? 60); second++) {
    writer.send({ write: 1000 });
    await wait(1000);
  }
  const b = await ask(server, "gc");
  console.log(`${rest[0] ?? 60} seconds with 1,000 changes each: ${kB(b.queued)} kB wait for the page that has stopped, the server has ${kB((b.rss - a.rss) / 1024)} MB more`);
}
if (what === "week") {
  const { store, flush } = await import("../../../dist/index.js"), { persist } = await import("../../../dist/live-server.js"), changes = +(rest[0] ?? 168_000), file = join(folder, "week.jsonl");
  const board = store({ tasks: Array.from({ length: 1000 }, (_, i) => task(i)) });
  persist(board, file);
  flush();
  const size = statSync(file).size, began = now();
  let most = size, n = 0;
  for (let i = 0; i < changes; i++) {
    const tasks = board.tasks, one = tasks[(i * 7919) % tasks.length];
    // Of ten changes one is a new task, one takes a task away, one ticks a box, and seven change a text
    if (i % 10 === 0) tasks.push(task("new-" + ++n));
    else if (i % 10 === 5) tasks.splice((i * 7919) % tasks.length, 1);
    else if (i % 10 === 7) one.done = !one.done;
    else one.text = "Buy something for the party, and more of it " + i;
    flush();
    if (i % 1000 === 0) most = Math.max(most, statSync(file).size);
  }
  const each = (now() - began) / changes, last = statSync(file).size, again = store({ tasks: [] }), started = now();
  persist(again, file);
  flush();
  const took = now() - started, same = JSON.stringify(again) === JSON.stringify(board);
  console.log(`${changes.toLocaleString("en")} changes in a list of 1,000: ${each.toFixed(2)} ms for each. The file has ${kB(size)} kB at first, ${kB(most)} kB at most, ${kB(last)} kB at the end. A new start takes ${Math.round(took)} ms, then it has ${kB(statSync(file).size)} kB. The same data: ${same}`);
}
if (["room", "back", "rooms", "slow", "week"].includes(what)) process.exit();
