// Not a TLA+ model, on purpose: jods/stream is one queue and one timer, so
// a seeded random test against the real build is cheaper than a model and
// cannot drift.  It belongs in the vitest suite; it lives here as the
// example of where formal/protocols draws the line.
//
// Property: every event the source emits before teardown is applied exactly
// once, in order, whatever the mode (immediate, throttle, batch) and however
// emits, timer fires and re-entrant emits interleave; nothing is applied
// after teardown returns.
import path from "node:path";
import { pathToFileURL } from "node:url";
import { HERE } from "./tlc.mjs";

const DIST = process.env.JODS_DIST || path.resolve(HERE, "../../../dist");
const { store } = await import(pathToFileURL(path.join(DIST, "index.js")).href);
const { stream } = await import(pathToFileURL(path.join(DIST, "stream.js")).href);

let timers = [], id = 0;
globalThis.setTimeout = (fn, ms) => { timers.push({ id: ++id, fn, ms }); return id; };
globalThis.clearTimeout = (x) => { timers = timers.filter((t) => t.id !== x); };

let seed = Number(process.env.SEED || 1);
const rnd = (n) => { seed = (seed * 1664525 + 1013904223) >>> 0; return (seed >>> 10) % n; };

const RUNS = Number(process.env.RUNS || 3000);
const failures = new Map();
for (let run = 0; run < RUNS; run++) {
  timers = [];
  const mode = [{}, { throttle: 50 }, { batch: true }, { throttle: 50, batch: true }][rnd(4)];
  const stopInside = rnd(4) === 0 ? 3 + rnd(5) : -1; // sometimes a subscriber tears the stream down mid-flush
  const s = store({ log: [] });
  let emit, stop, stopped = false, next = 0, appliedAfterStop = 0;
  const sent = [];
  const send = () => { if (!stopped) sent.push(next); emit(next++); };
  stop = stream((e) => { emit = e; }, s, (ev, st) => {
    if (stopped) appliedAfterStop++;
    st.log.push(ev);
    if (ev === stopInside) { stopped = true; stop(); }
    else if (ev % 7 === 3 && next < 40) send(); // a re-entrant emit from inside an apply
  }, mode);
  const trace = [];
  for (let step = 0; step < 30 && !stopped; step++) {
    const pick = rnd(10);
    if (pick < 6) { trace.push("emit"); send(); }
    else if (pick < 9 && timers.length) { trace.push("fire"); timers.shift().fn(); }
    else if (pick === 9 && step > 20) { trace.push("stop"); stopped = true; stop(); }
  }
  const pendingAtStop = stopped;
  while (timers.length) timers.shift().fn();
  const got = [...s.log];
  const inOrder = got.every((v, i) => i === 0 || got[i - 1] < v);
  const problems = [];
  if (!inOrder) problems.push("events applied out of order or twice");
  if (!pendingAtStop && got.length !== sent.length) problems.push("an event was dropped without teardown");
  if (appliedAfterStop) problems.push("an event was applied after teardown returned");
  for (const p of problems) if (!failures.has(p)) failures.set(p, { run, mode: JSON.stringify(mode), stopInside, trace: trace.join(" "), got: JSON.stringify(got) });
}
// Known today (low severity): stop() called from inside a flush does not
// stop the rest of that flush.  Anything else, or this one going away, is news.
const KNOWN = ["an event was applied after teardown returned"];
for (const [p, f] of failures) console.log(`${KNOWN.includes(p) ? "known " : "NEW   "} ${p}\n       run ${f.run}, options ${f.mode}, stop inside apply of event ${f.stopInside}: ${f.trace}\n       applied ${f.got}`);
const surprise = [...failures.keys()].some((p) => !KNOWN.includes(p)) || KNOWN.some((p) => !failures.has(p));
console.log(`random-stream: ${RUNS} runs, ${failures.size} kinds of failure, ${surprise ? "UNEXPECTED" : "as expected"}`);
process.exit(surprise ? 1 : 0);
