// Several servers with one file: the old one still runs and gets changes while the next version starts. Before each step with the file it is decided who
// goes on, so this can try every order that there is. Whatever a page was told to be there has to be in the file, and exactly one server goes on.
//   node every-file-order.mjs [seconds]    every order of one change and one start, then [seconds] of random orders: more changes, more servers, and
//                                          sometimes one of them is killed at some step. Of two servers also in the middle of a line
//   TURNS=6      With a long file there are millions of orders. So there it is every order in which one of the two is interrupted at most so often
//   CODE=<path of another jods.mjs>
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isMainThread, Worker, workerData } from "node:worker_threads";

const now = Date.now() - 1e7, names = ["fstatSync", "openSync", "readFileSync", "renameSync", "rmSync", "writeFileSync"];
/** A server with its pages. who: for the numbers of the changes, `add` gives back whether the page hears that its change has arrived. */
const start = ({ store, keep, serve }, path, who) => {
  const list = store({ rows: [] }), heard = [];
  let say, n = 0;
  keep(list, path);
  serve(list, { send: (text) => heard.push(JSON.parse(text)), close() {}, addEventListener: (type, fn) => type === "message" && (say = fn) });
  say({ data: '{"hi":"","at":0}' });
  return {
    ids: () => list.rows.reduce((all, row) => all | (1 << row.id), 0),
    add(id) {
      heard.length = 0;
      try {
        say({ data: JSON.stringify({ ops: [[now + ++n, "p" + who, ["rows", [id]], { id }, id]] }) });
      } catch (e) {
        if (e.message !== "killed" && !/Somebody else has written/.test(e.message)) throw e;
      }
      return heard.some((m) => m.ok && !m.no);
    },
  };
};

if (!isMainThread) {
  const { memory, me, path, code } = workerData, m = new Int32Array(memory), result = 4 + 4 * me;
  let steps = false, drawn = 0;
  // Each one its own names, all of the same length (an odd number by 2 ** 20 has ten digits), and the same ones each time: only so the same order gives the same steps again
  Math.random = () => (2 * (me * 1000 + drawn++ % 1000) + 1) / 2 ** 20;
  // Until the scheduler says 0. It looks again after each signal: one that was meant for the last step can come this late
  const stop = (what) => { Atomics.store(m, me, what); Atomics.notify(m, me); while (Atomics.load(m, me) === what) Atomics.wait(m, me, what); };
  for (const [i, name] of names.entries()) {
    const real = fs[name];
    fs[name] = (...all) => {
      if (!steps) return real(...all);
      m[44 + me] = i;
      stop(1);
      if (m[48 + me]) { // it is killed here
        if (m[53] === 2 && name === "writeFileSync") { m[48 + me] = 2; steps = false; real(all[0], all[1].subarray(0, m[52])); steps = true; }
        m[48 + me] = 2;
        throw dead;
      }
      steps = false; // some of these call others, and that is one step
      try { return real(...all); } finally { steps = true; if (name === "renameSync") Atomics.add(m, 40, 1); }
    };
  }
  fs.fsyncSync = () => {}; // no other server can see that
  syncBuiltinESMExports();
  process.on("uncaughtException", () => {}); // that would end this server
  const jods = await import(code);
  const dead = Error("killed");
  let s, error;
  const add = (id, at) => { if (s?.add(id)) m[result + at] |= 1 << id; };
  const run = (fn) => { try { if (m[48 + me] < 2) fn(); } catch (e) { if (e !== dead && !/Somebody else has written/.test(e.message)) error = e; } };
  for (;;) {
    stop(2);
    // changes: so many by this server. first: it runs already
    const changes = m[3] >> (4 * me) & 15;
    s = error = undefined; drawn = 0; m[result] = m[result + 1] = m[result + 2] = m[result + 3] = 0;
    if (!me) run(() => (s = start(jods, path, me)));
    stop(2);
    steps = true;
    run(() => { if (me) s = start(jods, path, me); for (let k = 0; k < changes; k++) add(me * 8 + k, 0); });
    steps = false;
    stop(2);
    run(() => add(me * 8 + 6, 0)); // this one may still have to read the last words of another server
    stop(2);
    run(() => add(me * 8 + 7, 1));
    m[result + 2] = s?.ids() ?? 0;
    m[result + 3] = error ? 1 : 0;
    if (error) fs.writeFileSync(path + ".error", error.stack);
    await null;
  }
}

const seconds = +process.argv[2] || 20, folder = fs.mkdtempSync(join(tmpdir(), "jods-order-")), path = join(folder, "list.jsonl");
const source = process.env.CODE || new URL("jods.mjs", import.meta.url).pathname, text = fs.readFileSync(source, "utf8"), way = /from(\d*) > 4 \* size(\d*) \+ 1e6/;
if (!way.test(text)) throw Error("every-file-order.mjs has to be changed: when is the file written anew?");
const codes = [join(folder, "short.mjs"), join(folder, "long.mjs")];
fs.writeFileSync(codes[0], text);
fs.writeFileSync(codes[1], text.replace(way, "from$1 > 3.3 * size$2")); // one line with all, two starts of a server, and then a change: that is enough here
const jods = await import(codes[0]);
start(jods, path, 9).add(31);
start(jods, path, 9);
const base = fs.readFileSync(path, "utf8").split("\n").at(-2) + "\n", bits = (n) => [...Array(32).keys()].filter((k) => n >>> k & 1).join(" ");
let runs = 0, anew = 0;
const wrongs = {};

const world = async (servers, code) => {
  const memory = new SharedArrayBuffer(256), m = new Int32Array(memory);
  const workers = Array.from({ length: servers }, (_, me) => new Worker(new URL(import.meta.url), { workerData: { memory, me, path, code } }));
  const wait = (w) => { while (!Atomics.load(m, w)) Atomics.wait(m, w, 0); return Atomics.load(m, w); };
  const go = (w) => { Atomics.store(m, w, 0); Atomics.notify(m, w); };
  const all = [...Array(servers).keys()];
  /** One run. changes: how many each server gets. choose: who goes on, of so many. kill: this one, at this step. Gives back how it was decided. */
  const run = (changes, choose, [who, step] = [], most = Infinity) => {
    for (const end of ["", ".new", ".error"]) fs.rmSync(path + end, { force: true });
    fs.writeFileSync(path, base);
    m[3] = changes.reduce((n, c, w) => n | c << 4 * w, 0);
    m.fill(0, 48, 53);
    m[53] = servers;
    let killed = false, last, turns = 0;
    const points = [];
    for (const w of all) wait(w), go(w), wait(w), go(w);
    for (;;) {
      const ready = all.filter((w) => wait(w) === 1);
      if (!ready[0] && ready[0] !== 0) break;
      const can = turns < most || !ready.includes(last) ? ready : [last], c = choose(points.length, can.length);
      if (points.length === step && ready.includes(who)) {
        m[48 + who] = 1;
        m[52] = Math.floor(Math.random() * 200); // so much of the line
        points.push([0, 1, `${who}:killed at ${names[m[44 + who]]}`]);
        killed = true;
        go(who);
        continue;
      }
      if (can[c] !== last && ready.includes(last)) turns++;
      last = can[c];
      points.push([c, can.length, `${last}:${names[m[44 + last]].replace("FileSync", "").replace("Sync", "")}`]);
      go(last);
    }
    for (let k = 0; k < 2; k++) for (const w of all) go(w), wait(w);
    runs++;
    if (Atomics.exchange(m, 40, 0)) anew++;
    const said = all.reduce((n, w) => n | m[4 + 4 * w] | m[5 + 4 * w], 1 << 31), on = all.filter((w) => m[5 + 4 * w]), errors = all.filter((w) => m[7 + 4 * w]);
    fs.copyFileSync(path, path + ".copy");
    const file = start(jods, path + ".copy", 8).ids(), one = killed ? on.length < 2 : on.length === 1 && (servers > 2 || on[0] === 1), has = on.length ? m[6 + 4 * on[0]] : 0;
    const kind = errors.length ? "another error" : said & ~file ? "a change is lost in the file" : on.length && said & ~has ? "a change is lost in the server" : !one ? `the wrong one goes on: ${on.join(" and ") || "nobody"}` : "";
    if (kind) {
      const key = `${servers} servers, ${code === codes[0] ? "short" : "long"} file: ${kind}`;
      wrongs[key] = (wrongs[key] || 0) + 1;
      if (wrongs[key] === 1) console.log(`WRONG with ${key}, changes ${changes}: told ${bits(said)} | in the file ${bits(file)} | these go on: ${on}, and have ${bits(has)}\n  order ${points.map((p) => p[2]).join(" ")}\n  ${errors.length ? fs.readFileSync(path + ".error", "utf8").slice(0, 400) : ""}`);
    }
    return points;
  };
  while (all.some((w) => Atomics.load(m, w) !== 2)) await new Promise((done) => setTimeout(done, 5)); // they need this thread while they load
  return { run, end: () => Promise.all(workers.map((w) => w.terminate())) };
};

for (const code of codes) {
  const { run, end } = await world(2, code), before = runs, from = performance.now(), most = code === codes[0] ? Infinity : +(process.env.TURNS || 4);
  let order = [];
  for (;;) {
    const points = run([1, 1], (k) => order[k] || 0, [], most);
    while (points.length && points.at(-1)[0] + 1 === points.at(-1)[1]) points.pop();
    if (!points.length) break;
    order = points.map(([c]) => c);
    order[order.length - 1]++;
  }
  await end();
  console.log(`every order of one change and one start with a change, ${code === codes[0] ? "the file is short" : `the file is so long that it is written anew, at most ${most} interruptions`}: ${runs - before} orders in ${((performance.now() - from) / 1000).toFixed(1)} s`);
}
for (const servers of [2, 3]) for (const code of codes) {
  const { run, end } = await world(servers, code), before = runs;
  for (const until = performance.now() + seconds * 250; performance.now() < until; ) {
    const stay = Math.random(); // who goes on: sometimes one for a long time, sometimes always another one
    let last = 0;
    run(Array.from({ length: servers }, () => Math.floor(Math.random() * 4)), (_, n) => (last = Math.random() < stay ? Math.min(last, n - 1) : Math.floor(Math.random() * n)),
      Math.random() < 0.4 ? [Math.floor(Math.random() * servers), Math.floor(Math.random() * 25 * servers)] : []);
  }
  await end();
  console.log(`${servers} servers, up to 3 changes each, ${code === codes[0] ? "short" : "long"}: ${runs - before} random orders`);
}
fs.rmSync(folder, { recursive: true });
console.log(`${runs} orders, in ${anew} of them the file was written anew, wrong:`, wrongs);
process.exit(Object.keys(wrongs).length ? 1 : 0);
