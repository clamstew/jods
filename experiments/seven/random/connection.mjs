// node connection.mjs: what people see of the connection, case by case. The sockets are simple objects that deliver when told to
import { store, onUpdate, history, record, flush, persist, sync, serve, keep, isWhole } from "./jods.mjs";
globalThis.document ??= {}; // a browser: on a server persist() says nothing when there is no storage
let fails = 0;
const is = (what, a, b) => { const x = JSON.stringify(a), y = JSON.stringify(b); if (x !== y) fails++; console.log(x === y ? "ok   " : "WRONG", what, x === y ? "" : `\n      is  ${x}\n      not ${y}`); };
const wires = [];
/** A page's end of a new connection to `net.server` */
const dial = (net) => {
  const end = () => ({ on: { message: [], open: [], close: [] }, q: [], readyState: 0, addEventListener(t, f) { this.on[t].push(f); }, removeEventListener(t, f) { this.on[t] = this.on[t].filter((x) => x !== f); }, fire(t, e) { this.on[t].forEach((f) => f(e)); } });
  const a = end(), b = end();
  a.send = (x) => a.readyState === 1 && b.q.push(x); b.send = (x) => b.readyState === 1 && a.q.push(x);
  a.fail = () => { if (a.readyState === 3) return; a.readyState = b.readyState = 3; a.fire("close"); b.fire("close"); };
  // Who closes a WebSocket has sent all before
  a.close = () => { while (b.q.length) b.fire("message", { data: b.q.shift() }); a.fail(); }; b.close = () => { while (a.q.length) a.fire("message", { data: a.q.shift() }); a.fail(); };
  a.open = () => { if (!net.up || a.readyState) return; a.readyState = b.readyState = 1; serve(net.server, b, net.options); a.fire("open"); };
  a.run = (most = 1 / 0) => { let n = 0; while (n < most && (a.q.length || b.q.length)) { n++; if (b.q.length) b.fire("message", { data: b.q.shift() }); if (a.q.length) a.fire("message", { data: a.q.shift() }); } return n; };
  a.other = b; wires.push(a);
  return a;
};
const run = () => { flush(); for (let k = 0; k < 9; k++) for (const w of wires) w.open(), w.run(), flush(); };
const cut = () => { flush(); wires.splice(0).forEach((w) => w.fail()); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const page = (net, data) => { const s = store(structuredClone(data)), h = history(s), link = sync(s, () => dial(net)); return { s, h, link }; };
/** A place to save. What is written on it stays in `lines` */
const paper = () => { const at = { lines: [], link: () => ({ postMessage: (line) => void (isWhole(line) ? (at.lines = [line]) : at.lines.push(line)), addEventListener: (type, fn) => type === "message" && [...at.lines].forEach((data) => fn({ data })) }) }; return at; };
const data = { title: "Board", tasks: [{ id: 1, text: "one", done: false }, { id: 2, text: "two", done: false }] };

{ // Two pages
  const net = { up: true, server: store(structuredClone(data)) }, a = page(net, data), b = page(net, data), seen = [];
  onUpdate(b.s, () => seen.push([b.link.open, b.link.waiting]));
  run();
  a.s.tasks.push({ id: 3, text: "three", done: false }); b.s.tasks[0].done = true; run();
  is("both have both changes", [a.s, b.s, net.server].map((s) => [s.tasks.length, s.tasks[0].done]), [[3, true], [3, true], [3, true]]);
  const row = b.s.tasks[1]; a.s.tasks[1].text = "TWO"; run();
  is("the row is the same object, only the text is new", [b.s.tasks[1] === row, row.text], [true, "TWO"]);
  is("open and waiting can be followed", seen.at(-1), [true, 0]);

  // Offline
  net.up = false; cut();
  is("nobody is there", [a.link.open, b.link.open], [false, false]);
  a.s.title = "A"; a.s.tasks.splice(0, 1); b.s.tasks[0].text = "b was here"; b.s.tasks[2].done = true; flush();
  is("so many wait", [a.link.waiting, b.link.waiting], [2, 2]);
  net.up = true; await wait(900); run();
  is("then all is there", [a.s, b.s, net.server].map((s) => JSON.stringify(s)), Array(3).fill(JSON.stringify(net.server)));
  is("what b wrote into the deleted row is hidden", [a.s.title, a.s.tasks.map((t) => t.id)], ["A", [2, 3]]);
  is("nobody waits", [a.link.waiting, b.link.waiting], [0, 0]);
  a.h.undo(); run();
  is("a takes back what it did, and gets what b wrote into the row meanwhile", b.s.tasks[0], { id: 1, text: "b was here", done: true });
  is("the title is Board again, the rest of b is still there", [b.s.title, b.s.tasks[2].done], ["Board", true]);

  // The server starts again without the data
  net.up = false; cut(); net.server = store({ title: "New", tasks: [{ id: 9, text: "nine", done: false }] }); a.s.tasks[0].text = "not sent yet"; flush();
  net.up = true; await wait(900); run();
  is("the content of the server counts", [a.s, b.s].map((s) => [s.title, s.tasks.map((t) => t.id)]), [["New", [9]], ["New", [9]]]);
}
{ // Undo after the server started again, with the same data
  const net = { up: true, server: store(structuredClone(data)) }, a = page(net, data), b = page(net, data); run();
  a.s.title = "first"; flush(); a.s.tasks[0].text = "second"; flush(); run(); b.s.tasks[1].text = "by b"; run();
  const lines = JSON.stringify({ sure: [] }), all = record(net.server), copy = store(structuredClone(data)), to = record(copy);
  net.up = false; cut();
  const { all: every } = await import("./jods.mjs"); to.take(JSON.parse(JSON.stringify(every(all.root))), undefined, true); net.server = copy; // like from a file
  net.up = true; await wait(900); run();
  is("the same data", JSON.stringify(a.s), JSON.stringify(copy));
  a.h.undo(); run(); is("undo still knows its steps: the second", [b.s.tasks[0].text, b.s.title], ["one", "first"]);
  a.h.undo(); run(); is("the first", [b.s.title, b.s.tasks[1].text], ["Board", "by b"]);
  a.h.redo(); a.h.redo(); run(); is("and again", [b.s.title, b.s.tasks[0].text], ["first", "second"]);
}
{ // Refused
  const net = { up: true, server: store(structuredClone(data)), options: { canWrite: (path, value) => path[0] !== "title" && value?.text !== "bad" } }, a = page(net, data), b = page(net, data); run();
  a.s.title = "mine"; a.s.tasks[0].done = true; a.s.tasks.push({ id: 5, text: "bad", done: false }, { id: 6, text: "good", done: false }); flush();
  is("it shows at once", [a.s.title, a.s.tasks.length], ["mine", 4]);
  run();
  is("what is not allowed goes back, the rest stays", [a.s.title, a.s.tasks[0].done, a.s.tasks.map((t) => t.id)], ["Board", true, [1, 2, 6]]);
  is("the others never saw it", [b.s.title, b.s.tasks.map((t) => t.id), a.link.waiting], ["Board", [1, 2, 6], 0]);
}
{ // Saved on the device
  class Disk { get length() { return Object.keys(this).length; } key(i) { return Object.keys(this)[i]; } getItem(k) { return this[k] ?? null; } setItem(k, v) { this[k] = v; } removeItem(k) { delete this[k]; } }
  const disk = new Disk(), net = { up: true, server: store(structuredClone(data)) };
  const open = () => { const s = store(structuredClone(data)); persist(s, "board", disk); return { s, link: sync(s, () => dial(net)) }; };
  let a = open(); run(); net.up = false; cut(); a.s.tasks[0].text = "in the tunnel"; a.s.tasks.splice(1, 1); flush(); a.link();
  a = open(); is("after a reload without a connection", [a.s.tasks, a.link.waiting], [[{ id: 1, text: "in the tunnel", done: false }], 2]);
  net.up = true; run(); is("later it is on the server", net.server.tasks, [{ id: 1, text: "in the tunnel", done: false }]);
  { // A test often has a storage of its own. What it keeps is not among its properties, so only length and key() say what is there
    const kept = new Map(), box = { get length() { return kept.size; }, key: (i) => [...kept.keys()][i] ?? null, getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, v), removeItem: (k) => void kept.delete(k) };
    const one = store({ n: 0 }); persist(one, "n", box)(); const two = store({ n: 0 }), stop = persist(two, "n", box); two.n = 5; flush(); stop();
    const three = store({ n: 0 }); persist(three, "n", box); flush(); is("saved in a storage that is only its methods", three.n, 5);
  }
  is("two keys on the device do not mix", Object.keys(disk).filter((k) => !k.endsWith("/board")), []);
}
{ // The device is full, or does not allow to save. All goes on, and it is saved as soon as there is place again
  class Disk { get length() { return Object.keys(this).length; } key(i) { return Object.keys(this)[i]; } getItem(k) { return this[k] ?? null; } setItem(k, v) { if (left(k) + v.length > limit) throw Error("full"); this[k] = v; } removeItem(k) { delete this[k]; } }
  let limit = 1e6; const disk = new Disk(), left = (k) => Object.keys(disk).reduce((n, x) => n + (x === k ? 0 : disk[x].length), 0), said = [], { error } = console;
  console.error = (...x) => said.push(x[0]);
  const s = store(structuredClone(data)), again = () => { const s = store(structuredClone(data)); persist(s, "board", disk)(); return s; };
  persist(s, "board", disk);
  s.title = "one"; flush(); limit = left() + 10;
  s.title = "two"; flush(); is("two did not fit beside the other lines, but all as one does, without the history", again().title, "two");
  limit = 0; s.title = "three"; flush(); s.tasks[0].text = "four"; flush();
  is("nothing fits any more: it says so once", said, ['[jods] "board" is not saved on this device.']);
  limit = 1e6; s.tasks[1].text = "five"; flush(); is("there is place again: everything is there, also what did not fit before", [again().title, again().tasks.map((t) => t.text)], ["three", ["four", "five"]]);
  said.length = 0; const blocked = new Proxy({}, { get() { throw Error("not allowed"); }, ownKeys() { throw Error("not allowed"); } }), b = store(structuredClone(data));
  persist(b, "board", blocked); b.title = "works"; flush(); is("a browser that does not allow it", [b.title, said], ["works", ['[jods] "board" is not saved on this device.']]);
  console.error = error;
}
for (const which of [0, 1, 2]) { // One line on the device is damaged. The others still count
  class Disk { get length() { return Object.keys(this).length; } key(i) { return Object.keys(this)[i]; } getItem(k) { return this[k] ?? null; } setItem(k, v) { this[k] = v; } removeItem(k) { delete this[k]; } }
  const disk = new Disk(), open = () => { const s = store(structuredClone(data)); persist(s, "board", disk); return s; }, said = [], { error } = console, s = open();
  s.title = "one"; flush(); s.tasks.push({ id: "9", text: "two" }); flush();
  const key = Object.keys(disk).sort()[which]; disk[key] = disk[key].slice(0, -9);
  console.error = (...x) => said.push(x[0]); const again = open(); console.error = error;
  is(`line ${which} is damaged`, [again.title, again.tasks.some((t) => t.id === "9"), said], [which === 1 ? data.title : "one", which !== 2, ['[jods] "board" has a damaged line on this device.']]);
  console.error = (...x) => said.push(x[0]); again.title = "later"; flush(); const third = open(); console.error = error;
  is("and it is gone after the next change", [third.title, third.tasks.some((t) => t.id === "9"), said.length], ["later", which !== 2, 1]);
}
{ // The file cannot be written any more
  const fs = await import("node:fs"), dir = fs.mkdtempSync((await import("node:os")).tmpdir() + "/jods-"), path = dir + "/board.jsonl", { error } = console, said = [];
  const net = { up: true, server: store(structuredClone(data)) }; keep(net.server, path);
  const a = page(net, data); run(); a.s.title = "saved"; run();
  const lines = () => { const s = store(structuredClone(data)); fs.copyFileSync(path, dir + "/copy.jsonl"); keep(s, dir + "/copy.jsonl")(); return s.title; }; // a store with the file itself counts as the next server
  is("in the file", [lines(), a.link.waiting], ["saved", 0]);
  const end = (e) => said.push(e.code); // what nobody catches ends the process
  fs.rmSync(dir, { recursive: true }); console.error = () => {}; process.on("uncaughtException", end);
  net.server.tasks[0].text = "by the server"; await wait(2); is("the server cannot write what it did itself: it ends", said, ["ENOENT"]);
  a.s.title = "lost"; flush(); let thrown; try { run(); } catch (e) { thrown = e.code; }
  is("a change of a page: the server ends", [thrown, a.link.waiting], ["ENOENT", 1]);
  fs.mkdirSync(dir); try { a.s.title = "again"; run(); thrown = 0; } catch (e) { thrown = e.code; }
  is("also when it could write again: the change before is not in there", [thrown, a.link.waiting], ["ENOENT", 1]);
  await wait(2); process.off("uncaughtException", end); console.error = error; fs.rmSync(dir, { recursive: true });
}
{ // What was saved counts, not what the code begins with
  class Disk { get length() { return Object.keys(this).length; } key(i) { return Object.keys(this)[i]; } getItem(k) { return this[k] ?? null; } setItem(k, v) { this[k] = v; } removeItem(k) { delete this[k]; } }
  const disk = new Disk(), open = (start) => { const s = store(start), end = persist(s, "board", disk); return { s, end }; };
  let a = open({ theme: "light", columns: [{ id: "todo", cards: [] }, { id: "done", cards: [] }] }); a.s.columns[1].cards.push({ id: 1, text: "a card" }); flush(); a.end();
  await wait(2); // two starts in one millisecond have no order
  a = open({ theme: "dark", columns: [{ id: "todo", cards: [] }, { id: "finished", cards: [] }], labels: ["red"] });
  is("a column has another name in the next version: no card is lost", a.s, { theme: "light", columns: [{ id: "todo", cards: [] }, { id: "done", cards: [{ id: 1, text: "a card" }] }], labels: ["red"] });
  a.s.labels.push("blue"); flush(); a.end(); await wait(2); a = open({ theme: "dark", columns: [], labels: [], more: 1 }); is("and once more", [a.s.labels, a.s.columns.length, a.s.more], [["red", "blue"], 2, 1]);
}
{ // The code of the server and of the page got a new key since the last version
  const net = { up: true, server: store({ title: "Old", tasks: [] }) }, a = page(net, { title: "Board", tasks: [], labels: [] }), b = page(net, { title: "Board", tasks: [], labels: [] }); run();
  a.s.labels.push({ id: 1, name: "red" }); b.s.labels.push({ id: 2, name: "blue" }); run();
  is("a new list that the server does not know yet works", [a.s, b.s, net.server].map((s) => [s.title, s.labels.map((l) => l.id).sort()]), Array(3).fill(["Old", [1, 2]]));
}
{ // Texts in a list: tags, votes, chosen ids
  const net = { up: true, server: store({ tasks: [{ id: 1, text: "one", votes: ["pip"] }], tags: ["a", "b", "c"], lines: ["one", "two"] }) }, a = page(net, { tasks: [], tags: [], lines: [] }), b = page(net, { tasks: [], tags: [], lines: [] }); run();
  a.s.tasks[0].votes.push("dewey"); b.s.tasks[0].votes.push("ada"); a.s.tags.push("d"); b.s.tags.splice(1, 1); b.s.tags.unshift("e"); run();
  is("two vote at the same time, one adds a tag while another one goes", [a.s, b.s, net.server].map((s) => [[...s.tasks[0].votes].sort(), s.tags]), Array(3).fill([["ada", "dewey", "pip"], ["e", "a", "c", "d"]]));
  a.s.tasks[0].votes.push("tim"); b.s.tasks[0].votes.push("tim"); run(); is("both add the same: it is there once", b.s.tasks[0].votes.filter((v) => v === "tim").length, 1);
  a.h.undo(); a.h.undo(); run(); // "tim" stays if the other one was later with it
  is("undo takes back only the own vote and tag", [[...b.s.tasks[0].votes].filter((v) => v !== "tim").sort(), b.s.tags], [["ada", "pip"], ["e", "a", "c"]]);
  for (const text of ["one,", "one, ", "one, t", "one, tw", "one, two"]) a.s.lines[0] = text, run();
  is("typing in a text of a list leaves nothing behind", [b.s.lines, record(net.server).place(["lines"]).r?.size || 0], [["one, two", "two"], 0]);
}
{ // What the review found (../review), as it is now
  const { now } = Date, as = (ms, fn) => { Date.now = () => now() + ms; try { fn(); flush(); } finally { Date.now = now; } }, day = 864e5, start = { title: "Plan", list: [{ id: 7, title: "Buy milk", done: false }] };
  { // t1: a phone whose clock is three days ahead
    const net = { up: true, server: store(structuredClone(start)) }, phone = page(net, start), laptop = page(net, start); run();
    as(3 * day, () => (phone.s.title = "by the phone")); run(); laptop.s.title = "by the laptop"; run();
    is("a clock three days ahead: who writes later wins", [phone.s.title, laptop.s.title, net.server.title], Array(3).fill("by the laptop"));
    net.up = false; cut(); as(3 * day, () => (phone.s.title = "offline")); net.up = true; await wait(900); run(); await wait(2); laptop.s.title = "after that"; run();
    is("also after it was offline", [phone.s.title, net.server.title], ["after that", "after that"]);
  }
  { // t3: the server forgets old deletions when it starts
    const file = { lines: [], postMessage(data) { isWhole(data) ? (this.lines = [data]) : this.lines.push(data); }, addEventListener(type, fn) { if (type === "message") this.lines.forEach((data) => fn({ data })); } };
    const begin = () => { const s = store(structuredClone(start)); keep(s, file); return s; }, knows = (id) => !!record(net.server).place(["list", [id]]);
    const net = { up: true, server: begin() }, phone = page(net, start), laptop = page(net, start), all = () => [phone.s.list, laptop.s.list, net.server.list]; run();
    laptop.s.list.push({ id: 8, title: "Eggs" }, { id: 9, title: "Tea" }); run(); laptop.s.list[1].title = "Ham"; run(); phone.s.list[1].done = true; run(); laptop.s.list.splice(1, 1); run(); phone.s.list.splice(1, 1); run();
    is("two rows are gone, and the server still knows them", [all().map((l) => l.length), knows(8), knows(9)], [[1, 1, 1], true, true]);
    const again = async (ms) => { cut(); as(ms, () => (net.server = begin())); await wait(900); run(); };
    await again(day); is("also after it started again", [all().map((l) => l.length), knows(8)], [[1, 1, 1], true]);
    await again(32 * day); is("a month later it does not, and they do not come back", [all().map((l) => l.length), knows(8), knows(9)], [[1, 1, 1], false, false]);
    laptop.h.undo(); run(); is("who takes one back brings all that was in it", all().map((l) => l[1]), Array(3).fill({ id: 8, title: "Ham", done: true }));
    phone.h.undo(); phone.h.redo(); phone.h.undo(); run(); is("and the other one too", all().map((l) => l.map((x) => x.id)), Array(3).fill([7, 8, 9]));
    // Offline for a month: the server has not heard of this deletion yet
    net.up = false; cut(); as(-32 * day, () => phone.s.list.splice(0, 1)); net.up = true; await again(1); is("a deletion that nobody knows yet is not forgotten", all().map((l) => l.map((x) => x.id)), Array(3).fill([8, 9]));
  }
  { // t4: a refused change does not hurt the ones beside it
    const net = { up: true, server: store(structuredClone(start)), options: { canWrite: (path, value) => value !== "" } }, a = page(net, start), b = page(net, start); run();
    a.s.title = ""; flush(); a.s.title = "Eggs"; flush(); run(); is("empty is refused, what was typed right after it stays", [a.s.title, b.s.title], ["Eggs", "Eggs"]);
    a.s.title = ""; flush(); b.s.title = "Bread"; run(); is("a refused change of one, an allowed one of the other", [a.s.title, b.s.title, net.server.title], ["Bread", "Bread", "Bread"]);
  }
  { // t2: what an app will hit
    const net = { up: true, server: store({ list: structuredClone(start.list), n: 0, updatedAt: 0 }) }, a = page(net, { list: [], n: 0, updatedAt: 0 }), b = page(net, { list: [], n: 0, updatedAt: 0 }); run(); let runs = 0;
    a.s.list.splice(0, 1); b.s.list[0].done = true; run(); a.h.undo(); run(); is("one deletes a row, the other ticks it, the deletion is taken back: the tick is there", b.s.list, [{ id: 7, title: "Buy milk", done: true }]);
    for (const x of [a, b]) onUpdate(x.s, () => { runs++; x.s.updatedAt = x.s.n + Date.now(); }); run(); runs = 0; a.s.n++; for (let i = 0; i < 50; i++) await wait(2), run();
    is("both write the time in a subscriber: it ends", runs < 9, true);
  }
}
{ // What a long random run found
  const start = { user: { name: "Pip", city: "Oak" }, own: {} };
  /** The tabs of one browser */
  const device = () => {
    const disk = Object.create({ get length() { return Object.keys(this).length; }, key(i) { return Object.keys(this)[i]; }, getItem(k) { return this[k] ?? null; }, setItem(k, v) { this[k] = v; }, removeItem(k) { delete this[k]; } }), on = [], lines = () => Object.keys(disk).sort();
    const open = (net) => {
      globalThis.addEventListener = (type, fn) => type === "storage" && on.push(fn);
      const s = store(structuredClone(start)), save = persist(s, "board", disk), news = on.at(-1), link = sync(s, () => dial(net));
      delete globalThis.addEventListener;
      return { s, link, hears: (key, newValue = disk[key]) => news({ key, newValue, storageArea: disk }), close() { link(); save(); } };
    };
    return { disk, lines, open };
  };
  { // a does not know that it was deleted, and writes into it. b knows, and made a new one before that. c comes in between
    const server = store(structuredClone(start)), net = { up: true, server }, late = { up: true, server }, a = page(net, start), b = page(late, start); run();
    const back = async (x) => { while (!x.link.open) await wait(50), run(); };
    net.up = false; cut(); delete server.user; await back(b); late.up = false; cut();
    b.s.user = { name: "Dewey", city: "Elm" }; flush();
    const was = Date.now, later = Math.max(Date.now(), record(b.s).c) + 1; Date.now = () => later; a.s.user.name = "Ada"; flush(); Date.now = was;
    net.up = true; await back(a); const c = page(net, start); run(); is("a page comes while it is gone", [c.s.user, server.user], [undefined, undefined]);
    late.up = true; await back(b);
    is("then it is there again: everybody has the same, also what was written into it meanwhile", [a.s, b.s, c.s, server].map((s) => s.user), Array(4).fill({ name: "Ada", city: "Elm" }));
  }
  { // Deleted, and taken back while offline. The server starts again and has forgotten it
    const net = { up: true, server: store(structuredClone(start)) }, a = page(net, start); run();
    a.s.own.note = { text: "mine", tags: ["x"] }; run(); a.s.own.note.tags.push("y"); run(); delete a.s.own.note; run();
    net.up = false; cut(); a.h.undo(); flush(); net.server = store(structuredClone(start)); net.up = true; while (!a.link.open) await wait(50), run();
    is("what was taken back while offline is there, with all that was in it", [a.s.own, net.server.own, a.link.waiting], [{ note: { text: "mine", tags: ["x", "y"] } }, { note: { text: "mine", tags: ["x", "y"] } }, 0]);
  }
  { // Made and deleted while offline. The connection ends as soon as the server answers, then it starts again and has forgotten both
    const net = { up: true, server: store(structuredClone(start)) }, a = page(net, start), w = wires.at(-1);
    a.s.own.note = { text: "mine" }; flush(); delete a.s.own.note; flush(); w.open(); w.run(2);
    is("both are confirmed at once", a.link.waiting, 0);
    cut(); net.server = store(structuredClone(start)); while (!a.link.open) await wait(50), run();
    is("what was deleted does not come back", [a.s.own, net.server.own, a.link.waiting], [{}, {}, 0]);
  }
  { // While it was gone, b wrote into it. Now a takes the deletion back. c hears of that and of what b wrote in one message, and is closed right after it
    const server = store(structuredClone(start)), net = { up: true, server }, late = { up: true, server }, a = page(net, start), b = page(late, start); run();
    late.up = false; cut(); while (!a.link.open) await wait(50), run(); delete a.s.user; run(); await wait(2); b.s.user.city = "Elm"; flush(); late.up = true; while (!b.link.open) await wait(50), run();
    const { open } = device(), c = open(net), w = wires.at(-1); run();
    is("c does not see it", [c.s.user, server.user], [undefined, undefined]);
    a.h.undo(); flush(); for (const x of wires) if (x !== w) x.run(); is("one message for c, with all of it", [w.q.length, w.run(1), c.s.user], [1, 1, { name: "Pip", city: "Elm" }]); c.close();
    net.up = false; const d = open(net); is("the next tab has it from the device, without a connection", d.s.user, { name: "Pip", city: "Elm" }); d.close();
  }
  { // The server does not take what a wrote. b knows that already. a does not, and hears of what somebody else wrote in that place before. Then both are closed
    const { lines, open } = device(), server = store(structuredClone(start)), net = { up: true, server, options: { canWrite: (path, value) => value !== "bad" } };
    const a = open(net), b = open(net); run(); const [wa, wb] = wires.slice(-2), you = dial(net), n = Date.now(); you.open(); await wait(3);
    a.s.user.name = "bad"; flush(); b.hears(lines().at(-1)); flush(); wb.run(); flush(); is("b knows that it was refused", [a.s, b.s].map((s) => s.user.name), ["bad", "Pip"]);
    you.send(JSON.stringify({ ops: [[n, "you", ["user", "name"], "Ada"], [n + 1, "you", ["own", "y"], 1]] })); you.run(); wa.run(1); flush(); is("for a it still waits", [a.s.user.name, a.link.waiting], ["bad", 1]);
    net.up = false; cut(); a.close(); b.close(); await wait(2);
    const c = open(net); net.up = true; while (!c.link.open) await wait(50), run(); is("the next tab knows what somebody else wrote", [c.s.user.name, c.s.own.y], ["Ada", 1]); c.close();
  }
  { // The clock of a page is 40 seconds ahead. The server starts again, and then the computer goes off: the last line of the file is not there
    const sheet = paper();
    const net = { up: true }, begin = () => { net.server = store(structuredClone(start)); sync(net.server, sheet.link()); dial(net).open(); flush(); };
    begin(); const you = dial(net); you.open(); you.send(JSON.stringify({ ops: [[Date.now() + 4e4, "you", ["user", "name"], "Ada"]] })); you.run(); flush(); cut(); begin();
    const a = page(net, start); run(); net.server.user.city = "Elm"; flush(); run(); is("a page hears what the server writes", a.s.user, { name: "Ada", city: "Elm" });
    cut(); sheet.lines.pop(); begin(); net.server.own.y = 1; flush(); while (!a.link.open) await wait(50), run();
    is("what was lost there is gone here too, and what is new is here", [a.s.user, a.s.own], [net.server.user, net.server.own]); is("what the server has", [net.server.user, net.server.own], [{ name: "Ada", city: "Oak" }, { y: 1 }]);
  }
  { // The server writes something and ends. That is still on its way to a when b, which is connected again already, tells a of the next start
    const { lines, open } = device(), net = { up: true, server: store(structuredClone(start)) }, a = open(net), b = open(net); run(); const [wa, wb] = wires.splice(-2);
    net.server.user.name = "Ada"; flush(); await wait(3); wb.close(); net.server = store(structuredClone(start)); net.server.own.y = 1; flush(); while (!b.link.open) await wait(50), run();
    a.hears(lines().at(-1)); flush(); is("a knows the next start", [a.s.user.name, a.s.own.y], ["Pip", 1]);
    wa.run(); flush(); is("what the server wrote before it ended does not come back", a.s.user.name, "Pip");
    while (!a.link.open) await wait(50), run(); is("and a is connected to the next one", [a.s, b.s].map((s) => [s.user.name, s.own.y]), Array(2).fill(["Pip", 1])); a.close(); b.close();
  }
  { // a says hello and changes something, and the server takes it. b, without a connection, answers a little late: it writes down all that it knows. Then the page is opened again, also without
    const { disk, lines, open } = device(), server = store(structuredClone(start)), net = { up: true, server }, late = { up: true, server }, b = open(late); run(); late.up = false; cut();
    const a = open(net), [hello] = lines(); run(); a.s.user.name = "Ada"; a.s.own.x = 25; run(); await wait(5); b.hears(hello); net.up = false; cut(); a.close(); b.close();
    is("the last line has everything that b knows, and that is less", lines().map((k) => [!!JSON.parse(disk[k]).sure?.some((op) => !op[2].length), disk[k].includes("Ada")]), [[false, true], [false, true], [true, false]]);
    const c = open(net); is("what the server has is there after a reload without a connection", [c.s.user.name, c.s.own, c.link.waiting], ["Ada", { x: 25 }, 0]); c.close();
  }
  { // A new tab hears first what somebody changed, and then from another tab all, without that. Its code has a key that the server does not know
    const more = { n: 1, m: 1, list: [{ id: 1, n: 1 }] }, server = store(structuredClone(start)), net = { up: true, server }; page(net, start); run(); const r = record(server), of = r.root.o[1], { all } = await import("./jods.mjs"), sure = JSON.parse(JSON.stringify(all(r.root)));
    const s = store(structuredClone({ ...start, more })), h = history(s); let hear; sync(s, { postMessage() {}, addEventListener: (t, f) => (hear = (m) => f({ data: JSON.stringify(m) })) }); const { more: same } = s, [row] = same.list;
    s.more.m = 2; flush(); const n = Date.now(); hear({ sure: [[n, "you", ["own", "x"], 25], [n + 1, "you", ["more", "n"], 5], [n + 2, "you", ["more", "k"], 7]], of, from: 5, at: 9 }); is("it takes the change", [s.own, s.more.n, s.more.k], [{ x: 25 }, 5, 7]);
    hear({ sure, ops: [], of, from: 0, at: 5 }); is("only what is in its own code is new for the server, and what was changed there by itself", [...record(s).wait].map((op) => [op[2].join("."), op[3]]), [["more.m", 2], ["more", more]]);
    is("the objects are the same", [s.more === same, s.more.list[0] === row, s.own, s.more], [true, true, {}, { ...more, m: 2 }]); const link = sync(s, () => dial(net)); run(); is("the server gets it", [server.more, server.own, link.waiting], [{ ...more, m: 2 }, {}, 0]);
  }
  { // The server does not allow to move a row
    const list = [1, 2, 3].map((id) => ({ id })), net = { up: true, server: store({ list }), options: { canWrite: () => false } }, a = page(net, { list }); run();
    a.s.list.reverse(); run(); is("a move that is not allowed goes back", [a.s.list.map((x) => x.id), a.link.waiting], [[1, 2, 3], 0]);
  }
  for (const [what, ms, options] of [["whose clock is 50 minutes ahead", 3e6], ["that write what is not allowed", 0, { canWrite: (path) => path[0] !== "own" }]]) {
    // Both tell each other of it, and both send it. The other one's message is always a little late
    const net = { up: false, server: store(structuredClone(start)), options }, tabs = [], news = [], { now } = Date; Date.now = () => now() + ms;
    for (const k of [0, 1]) { const s = store(structuredClone(start)); let fn; sync(s, { postMessage: (data) => news.push([k, data]), addEventListener: (t, f) => (fn = f) }); tabs.push({ s, link: sync(s, () => dial(net)), hear: (data) => fn({ data }) }); }
    const tell = () => { for (const [k, data] of news.splice(0)) tabs[1 - k].hear(data); flush(); };
    for (let k = 9; k--; ) tell(); tabs[0].s.own.x = 1; tabs[0].s.user.name = "Ada"; flush(); for (let k = 9; k--; ) tell();
    net.up = true; Date.now = now; let rounds = 0; for (; rounds < 50 && (!rounds || news.length); rounds++) { for (const w of wires) w.open(), w.run(); flush(); tell(); }
    is("two tabs " + what + ": they come to rest", [rounds < 9, tabs.map((t) => [t.s.user.name, t.s.own, t.link.waiting])], [true, Array(2).fill(["Ada", options ? {} : { x: 1 }, 0])]);
  }
  { // What a tab heard from the server is on the device in a line of its own. Another tab hears of it only after it wrote down all that it knows itself
    const { disk, lines, open } = device();
    let server = store(structuredClone(start)); const late = { up: true, server }, net = { up: true, server };
    const back = async (x) => { while (!x.link.open) await wait(50), run(); };
    // Then it hears more from the server, and is closed
    const a = open(late); run(); late.up = false; cut(); server.user.name = "Dewey"; flush(); await wait(5);
    const b = open(net), [whole] = lines(); run(); const line = lines().at(-1); b.close(); await wait(5);
    a.hears(whole); a.hears(line); is("a knows it from b", a.s.user, { name: "Dewey", city: "Oak" });
    server.user.city = "Elm"; late.up = true; await back(a); a.close();
    const c = open(net); run(); is("c asks for all that is not on the device", c.s.user, { name: "Dewey", city: "Elm" }); c.close();
    // The server had many changes in one moment, so its numbers are ahead of the clock. Then it lost all of it, and its new start counts from a lower number
    for (const k of lines()) delete disk[k];
    for (let k = 3e3; k--; ) (server.own.n = k), flush();
    const d = open(net); run(); net.up = late.up = false; cut(); await wait(5);
    server = net.server = late.server = store(structuredClone(start)); late.up = true; const e = open(late); run(); const all = lines().at(-1); late.up = false; cut();
    server.user.name = "Ada"; flush(); d.hears(all); net.up = true; await back(d);
    is("also when a tab hears from another one that the server started again", d.s.user, { name: "Ada", city: "Oak" }); d.close(); e.close();
  }
  { // Two tabs saved in the same millisecond, so after a reload a deletion comes before what it deletes
    const net = { up: true, server: store(structuredClone(start)) }, a = dial(net), said = [], n = Date.now(); a.on.message.push(({ data }) => said.push(JSON.parse(data).no)); a.open();
    a.send(JSON.stringify({ ops: [[n + 9, "me", ["own", "x", true], 0], [n, "me", ["own", "x"], 2], [n + 5, "me", ["own", "y"], 3]] })); a.run();
    is("a deletion that comes too early counts", [net.server.own, said], [{ y: 3 }, [null]]);
  }
  { // One tab brought a deletion. Then an older change comes in, and there is no such row any more. Then a second tab brings the deletion too
    const net = { up: true, server: store({ rows: [{ id: 1 }, { id: 2 }] }) }, a = dial(net), said = [], n = Date.now(), op = [n + 5, "me", ["rows", [1], true], 0]; a.on.message.push(({ data }) => said.push(JSON.parse(data))); a.open();
    for (const ops of [[op], [[n, "you", ["rows"], [{ id: 9 }]]], [op]]) a.send(JSON.stringify({ ops })), a.run();
    is("the server does not refuse what it has", [net.server.rows, said.map((m) => m.no)], [[{ id: 9 }], [null, null, null]]);
  }
  { // The clock of a device is three days ahead. It wrote 1, then 4. A second tab brings the 1 too, and that much later
    const net = { up: true, server: store(structuredClone(start)) }, a = dial(net), said = [], day = 864e5, { now } = Date, n = now() + 3 * day; a.on.message.push(({ data }) => said.push(JSON.parse(data))); a.open();
    a.send(JSON.stringify({ ops: [[n + 9, "me", ["own", "x"], 4]] })); a.run(); const right = said[0].fix[0][1];
    for (const days of [0, 4]) { Date.now = () => now() + days * day; a.send(JSON.stringify({ ops: [[n, "me", ["own", "x"], 1]] })); a.run(); }
    a.send(JSON.stringify({ ops: [[n + 9, "me", ["own", "x"], 4]] })); a.run(); Date.now = now;
    is("what it wrote last counts, also four days later", [net.server.own.x, said.slice(1, 3).map((m) => [m.no, m.ops.at(-1)?.[3]]), said[3].fix], [4, Array(2).fill([[0], 4]), [[0, right]]]);
  }
}
{ // Clocks: Cleo's is 47 seconds ahead, that of Ada five minutes. Who writes later wins, also when the server corrects the time
  const net = { up: true, server: store(structuredClone(data)) }, real = Date.now, at = (off, fn) => { Date.now = () => real() + off; try { return fn(); } finally { Date.now = real; } };
  const cleo = at(47e3, () => page(net, data)), ada = at(3e5, () => page(net, data)); run();
  at(47e3, () => { cleo.s.tasks[0].text = "by Cleo"; cleo.s.tasks.push({ id: 3, text: "three", done: false }); flush(); }); run();
  at(3e5, () => { ada.s.tasks[0].text = "by Ada, later"; ada.s.tasks.splice(2, 1); flush(); }); run();
  is("what Ada did later counts", [ada.s, cleo.s, net.server].map((s) => s.tasks.map((t) => t.text)), Array(3).fill(["by Ada, later", "two"]));
}
{ // The clock of the server was a day ahead. Now it is right
  const net = { up: true, server: store(structuredClone(data)) }, real = Date.now, a = page(net, data); run();
  Date.now = () => real() + 864e5; net.server.title = "by the server"; flush(); Date.now = real; run();
  a.s.title = "by a"; flush(); run(); is("a page can still change that", [a.s.title, net.server.title], ["by a", "by a"]);
}
{ // The last change before the end
  const net = { up: true, server: store(structuredClone(data)) }, a = page(net, data), b = page(net, data); run();
  a.s.title = "the last words"; a.link(); run(); is("stop() sends what was changed right before it", [b.s.title, net.server.title], ["the last words", "the last words"]);
  a.s.title = "nobody hears this"; run(); is("and nothing after it", [b.s.title, a.link.open], ["the last words", false]);
}
{ // Somebody deletes a row while offline, and opens the page again only 40 days later
  const disk = {}, real = Date.now, box = { get length() { return Object.keys(disk).length; }, key: (i) => Object.keys(disk)[i], getItem: (k) => disk[k] ?? null, setItem: (k, v) => void (disk[k] = v), removeItem: (k) => void delete disk[k] };
  const net = { up: true, server: store({ list: [] }) }, open = () => { const s = store({ list: [] }); persist(s, "b", Object.create(box)); return { s, link: sync(s, () => dial(net)) }; };
  const a = open(); run(); net.server.list.push({ id: 1, t: "one" }, { id: 2, t: "two" }); run(); net.up = false; cut(); a.s.list.splice(0, 1); flush(); a.link();
  Date.now = () => real() + 40 * 864e5; net.up = true; const b = open(); run(); Date.now = real;
  is("the server hears of it, also after 40 days", [b.s.list, net.server.list], Array(2).fill([{ id: 2, t: "two" }]));
}
{ // The clock of a device is a day ahead. It is closed before it hears that its change has arrived, and the server starts again from its file
  const sheet = paper(), fresh = () => { const s = store(structuredClone(data)); sync(s, sheet.link()); return s; }, disk = {}, real = Date.now, box = { get length() { return Object.keys(disk).length; }, key: (i) => Object.keys(disk)[i], getItem: (k) => disk[k] ?? null, setItem: (k, v) => void (disk[k] = v), removeItem: (k) => void delete disk[k] };
  const device = Object.create(box), away = () => { const s = store(structuredClone(data)); persist(s, "b", device); return { s, link: sync(s, () => dial(net)) }; }, net = { up: true, server: fresh() };
  const d = away(); run(); Date.now = () => real() + 864e5; d.s.title = "from the device"; flush(); for (const w of wires) { for (const data of w.other.q.splice(0)) w.other.fire("message", { data }); w.q = []; } Date.now = real;
  is("the server has it", net.server.title, "from the device"); net.up = false; cut(); d.link();
  net.server = fresh(); net.up = true; const b = page(net, data); run(); b.s.title = "later, by b"; flush(); run();
  Date.now = () => real() + 3 * 864e5; const again = away(); run(); Date.now = real; is("and it does not come a second time", [net.server.title, again.s.title], Array(2).fill("later, by b"));
}
{ // The clock of a device is a day ahead. The server gives its change another number and writes that down. Then it starts twice, and nobody comes in between
  const sheet = paper(), fresh = () => { const s = store(structuredClone(data)); sync(s, sheet.link()); return s; }, net = { up: true, server: fresh() }, real = Date.now;
  const bring = (n = real() + 864e5) => { const tab = dial(net); tab.open(); tab.send(JSON.stringify({ ops: [[n, "me", ["title"], "old"]] })); tab.run(); return n; }, n = bring();
  is("the server has it", net.server.title, "old"); net.server.title = "later"; flush(); cut(); fresh(); net.server = fresh();
  Date.now = () => real() + 2 * 864e5; bring(n); Date.now = real; is("a second tab does not bring the old text back", net.server.title, "later");
}
for (const key of ["ops", "sure", "all", "constructor", "toString", "length", ""]) { // Names in the data that have a meaning somewhere
  const sheet = paper(), start = () => { const s = store({ title: "Board", map: {}, rows: [{ id: 1 }] }); sync(s, sheet.link()); return s; }, net = { up: true, server: start() }, a = page(net, { title: "Board", map: {}, rows: [{ id: 1 }] }); run();
  a.s.title = "New"; flush(); a.s.map[key] = { a: 1, [key]: 2 }; flush(); a.s.rows[0][key] = { a: 1, [key]: [3] }; flush(); a.s.map.gone = 1; a.s.map.x = { a: 1, [key]: 4 }; flush(); run(); const all = JSON.stringify(a.s);
  is(`a key "${key}": on the server, and after it started again`, [net.server, start()].map((s) => JSON.stringify(s)), [all, all]);
  delete a.s.map[key]; flush(); run(); is(`a key "${key}" that is deleted`, JSON.stringify(net.server), JSON.stringify(a.s));
}
{ // A key that is a Symbol: a note of the app, for this page only
  const net = { up: true, server: store(structuredClone(data)) }, a = page(net, data), b = page(net, data), mark = Symbol("mark"); run();
  a.s[mark] = 1; a.s.tasks[0][mark] = { seen: true }; a.s.tasks[1][mark] = 2; delete a.s.tasks[1][mark]; flush(); run();
  is("it is there, and nothing of it waits, is sent or can be taken back", [a.s[mark], a.s.tasks[0][mark], mark in a.s.tasks[1], a.link.waiting, a.h.canUndo, [b.s, net.server].map((s) => JSON.stringify(s))], [1, { seen: true }, false, 0, false, Array(2).fill(JSON.stringify(data))]);
  a.s.tasks[0].text = "ONE"; flush(); a.s.tasks[0][mark].seen = false; a.s.tasks.reverse(); flush(); run(); a.h.undo(); run();
  is("a row with one can be changed, moved and taken back", [b.s.tasks.map((t) => t.text), a.s.tasks[0][mark], JSON.stringify(a.s) === JSON.stringify(b.s)], [["ONE", "two"], { seen: false }, true]);
}
{ // A stranger sends anything
  const board = store({ title: "Board", tasks: [{ id: 1, text: "one" }] }), n = Date.now() + 5, op = (...rest) => JSON.stringify({ ops: [[n, "x", ...rest]] });
  const bad = ["hello", "", "null", "5", "[]", '"x"', '{"ops":5}', '{"ops":null}', '{"ops":[null]}', '{"ops":["abc"]}', '{"ops":[["zzz","x",["title"],"T"]]}', '{"ops":[[null,"x",["title"],"T"]]}', '{"ops":[[1e300,"x",["title"],"T"]]}', new Uint8Array([1, 2]),
    op(), op("title", "T"), op([], null), op([null], "T"), op([{}], "T"), op(["__proto__", "polluted"], 1), op(["__proto__"], { polluted: 1 }), op(["tasks", [1], "__proto__"], { polluted: 1 }), op(["constructor", "prototype", "polluted"], 1), op(["tasks", ["__proto__"], "polluted"], 1), op(["title", ["x"]], "T"), op(["tasks", [1]], { id: 2 }, 0), `{"ops":[[${n},"x",["deep"],${'{"a":'.repeat(3e3)}1${"}".repeat(3e3)}]]}`];
  const wrong = bad.filter((data) => {
    const on = {}, before = JSON.stringify(board);
    serve(board, { send() {}, close() {}, addEventListener: (type, fn) => (on[type] = fn) }, { onError() {} });
    try { on.message({ data }); flush(); on.message({ data: '{"hi":""}' }); } catch { return true; }
    return JSON.stringify(board) !== before || board.polluted || board.tasks[0].polluted || {}.polluted;
  });
  is("nothing of it counts, and the server goes on", wrong, []);
}
{ // No server for a long time. Here the time between two attempts passes at once
  const { setTimeout: later } = globalThis, waits = [];
  globalThis.setTimeout = (fn, ms) => (waits.push(ms), later(fn, 0));
  const end = sync(store(structuredClone(data)), () => ({ readyState: 0, send() {}, addEventListener: (type, fn) => type === "close" && later(fn, 0) }));
  await new Promise((done) => later(done, 400)); globalThis.setTimeout = later; end();
  is("it goes on trying, and never waits longer than 8 seconds", [waits.length > 20, Math.max(...waits) < 8000], [true, true]);
}
console.log(fails ? fails + " WRONG" : "all right");
process.exit();
