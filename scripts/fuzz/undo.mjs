// node scripts/fuzz/undo.mjs <folder with dist> [seconds] [first program]: undo against plain copies of the whole state.
// One turn is a random row of writes, undo(), redo(), travelTo(), flush() and clear(), in a batch() or not. The store holds dates, maps, NaN, a method, a getter,
// keys such as "" and `length`, and two stores inside each other. A second history of the same store and one of the store inside undo things too: for the first one that is a write.
// After each of these: is the state right, are currentIndex and length, and does everyone who reads them know? Prints `{}` when nothing is wrong,
// and otherwise the shortest program of each kind.
import { pathToFileURL } from "node:url";
const [, , dir, seconds = 20, first = 1] = process.argv, d = pathToFileURL(dir + "/dist/");
const { store, onUpdate, computed, flush } = await import(d + "index.js"), { history } = await import(d + "history.js"), { batch } = await import(d + "batch.js");
let seed, clock = 1e6;
const r = (n) => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff), (seed >> 8) % n), turn = async () => { for (let i = 0; i < 4; i++) await null; };
Date.now = () => clock;
const maps = [new Map([[1, 1]]), new Map([[1, 1]]), new Set([1])], none = Symbol();
// The whole state as text. JSON does not show a Map, NaN or undefined. Functions are no data.
const show = (v) =>
  maps.includes(v) ? "map" + maps.indexOf(v)
  : v instanceof Date ? "day" + +v
  : Array.isArray(v) ? `[${v.map(show)}]`
  : v && typeof v === "object" ? `{${Object.keys(v).sort().filter((k) => typeof v[k] !== "function").map((k) => (k || "nokey") + ":" + show(v[k]))}}`
  : typeof v === "string" ? JSON.stringify(v) : Object.is(v, -0) ? "-0" : String(v);
const kinds = {}, shortest = {};
let programs = 0, turns = 0, left = 0;
for (let id = +first, end = performance.now() + seconds * 1000; performance.now() < end; id++, programs++) {
  seed = id * 7919 + 1;
  let ids = 0, at = 0, time = 0, stop = 0, open = 0;
  const log = [], row = () => ({ id: ++ids, t: r(3), at: new Date(r(3)) });
  const deep = store({ z: 0 }), inner = store({ x: 0, rows: [row()], ...(r(2) ? { deep } : {}) });
  const s = store({ add(by) { this.n += by; }, n: 0, get double() { return this.n * 2; }, rows: [row(), row()], sel: null, ...(r(4) ? { inner } : {}) });
  const maxEntries = r(4) ? 1000 : 3, throttleMs = r(4) ? 0 : 300;
  const h = history(s, { maxEntries, throttleMs }), second = r(2) && history(s, { maxEntries: 1000 }), other = r(2) && history(inner);
  // Three kinds of readers: of the store too, only of the history, and through a computed value
  const now = (x) => `${x.canUndo} ${x.canRedo} ${x.currentIndex} ${x.length}`, heard = {}, all = computed(() => now(h));
  onUpdate(s, () => { void s.n; heard["of the store"] = [now(h), h]; });
  onUpdate(store({}), () => { heard["of the history"] = [now(h), h]; });
  onUpdate(s, () => { void s.rows.length; heard["of a computed value"] = [all(), h]; });
  // While one runs, a computed value is as new as the store
  let old = "";
  onUpdate(s, () => { void (s.n, s.sel); if (all() !== now(h)) old ||= `has "${all()}", not "${now(h)}"`; });
  // While one undo() runs, nobody sees a state in between
  let half = 0;
  for (const of of [s, inner]) onUpdate(of, () => { const text = show(s) + show(inner); if (half) half.push(text); });
  if (second) onUpdate(s, () => { void s.sel; heard["of the second history"] = [now(second), second]; });
  let model = [show(s)], turnsOfSecond = [show(s)];
  const wrong = (what, more) => {
    stop = 1;
    kinds[what] = (kinds[what] || 0) + 1;
    if (!shortest[what] || log.length < shortest[what][0]) shortest[what] = [log.length, `${what} (program ${id}): ${log.join(" ")}\n  ${more}`];
  };
  /** The writes so far end: a step, if there is something to see. For the second history too: undo() and flush() end the turn for everybody */
  const settle = () => {
    const text = show(s);
    open = 0;
    if (turnsOfSecond && text !== turnsOfSecond.at(-1)) turnsOfSecond.push(text);
    if (text !== model[at]) {
      if (time && clock - time < throttleMs) {
        model[at] = text;
        if (text === model[at - 1]) stop = 2;
      } else {
        model.length = ++at;
        model.push(text);
        if (at > maxEntries) model.shift(), at--;
        time = clock;
      }
    } else if (h.length !== model.length - 1 || h.currentIndex !== at) stop = 2; // a step with nothing to see: the copies cannot know of it
    if (stop) left++;
  };
  const check = (when) => {
    if (stop) return;
    if (s.add.name !== "add" || !Object.is(s.double, s.n * 2)) wrong(`the method or the getter after ${when}`, `${s.add} ${s.double}`);
    else if (show(s) !== model[at]) wrong(`the state after ${when}`, `is  ${show(s)}\n  not ${model[at]}`);
    else if (h.currentIndex !== at || h.length !== model.length - 1) wrong(`the index after ${when}`, `is ${h.currentIndex} of ${h.length}, not ${at} of ${model.length - 1}`);
  };
  const readers = (when) => {
    if (old && !stop) return wrong(`a computed value is old in a reader, ${when}`, old);
    if (!stop) for (const [who, [last, of]] of Object.entries(heard)) if (last !== now(of)) return wrong(`a reader ${who}, ${when}`, `has "${last}", not "${now(of)}"`);
  };
  const write = () => {
    const o = [s, s, s.rows, s.rows[0], s.inner, s.inner?.rows, s.inner?.rows[0], s.inner?.deep][r(8)] ?? s, where = o === s ? "s" : o === s.rows ? "rows" : o === s.rows[0] ? "row" : o === s.inner ? "inner" : o === s.inner?.deep ? "deep" : o === s.inner?.rows ? "inner.rows" : "inner.row";
    if (Array.isArray(o)) {
      const how = r(6), copy = o.map((x) => ({ ...x }));
      log.push(`${where}.${["push", "shift", "reverse", "copy", "length", "pop"][how]}`);
      [() => o.push(row()), () => o.shift(), () => o.reverse(), () => ((where === "rows" ? s : s.inner).rows = copy), () => (o.length = 0), () => o.pop()][how]();
    } else {
      const own = Object.keys(o).find((k) => /^[nxz]$|^t$/.test(k)), key = [own, "at", "extra", "", "length"][r(5)];
      const v = [r(3), r(3), null, NaN, undefined, new Date(r(3)), maps[r(3)], { a: r(2) }, none, new Date(NaN), Infinity, -0, "", [], { length: 0 }, { "": r(2) }][r(16)];
      log.push(`${where}.${key || "nokey"}=${v === none ? "delete" : show(v)}`);
      if (v !== none) o[key] = v;
      else if (key === own) o[key] = 1;
      else delete o[key];
    }
    open = 1;
  };
  const step = (inBatch) => {
    const k = r(14);
    if (stop) return;
    if (k < 8) {
      write(); // subscribers hear of it when the turn ends
      return;
    }
    if (k > 12 && (second || other)) {
      const which = other && (!second || r(2)) ? other : second, back = r(2);
      log.push(`${which === other ? "inner" : "second"}.${back ? "undo" : "redo"}()`);
      settle();
      if (stop) return;
      if (which === second) turnsOfSecond = undefined;
      back ? which.undo() : which.redo();
      settle();
      check("undo() of another history");
      readers("after undo() of another history");
      return;
    }
    settle();
    if (stop) return;
    const to = r(model.length), name = ["undo", "undo", "redo", "travelTo", r(3) ? "flush" : "clear"][k % 5];
    log.push(`${name}(${name === "travelTo" ? to : ""})`);
    flush(); // everybody hears what was written before
    half = [];
    h[name](to);
    const last = show(s) + show(inner), between = half.find((text) => text !== last);
    half = 0;
    if (between) wrong(`a state in between, in ${name}()`, `${between}\n  not ${last}`);
    time = 0;
    if (name === "undo") at = Math.max(0, at - 1);
    else if (name === "redo") at = Math.min(model.length - 1, at + 1);
    else if (name === "travelTo") at = to;
    else if (name === "clear") (model = [model[at]]), (at = 0);
    if (turnsOfSecond && last.slice(0, show(s).length) !== turnsOfSecond.at(-1)) turnsOfSecond.push(show(s));
    check(name + "()");
    if (name === "clear") flush();
    readers(`after ${name}()`);
  };
  try {
    for (let i = 0; i < 8 && !stop; i++, turns++) {
      const many = 1 + r(4), go = (inBatch) => { for (let k = 0; k < many; k++) step(inBatch); };
      clock += r(250);
      if (r(3)) go();
      else {
        log.push("batch(");
        batch(s, () => go(true));
        log.push(")");
        readers("after a batch()");
      }
      await turn();
      log.push("|");
      if (stop) break;
      if (open) settle();
      check("a turn");
      readers("after a turn");
    }
    for (let k = stop || !second || !turnsOfSecond ? 0 : turnsOfSecond.length - 1; k > 0; k--) {
      const text = show(s);
      for (let more = 0; more < 5 && show(s) === text; more++) second.undo(); // also here: a step with nothing to see
      if (show(s) !== turnsOfSecond[k - 1]) { wrong("the second history", `is  ${show(s)}\n  not ${turnsOfSecond[k - 1]}`); break; }
    }
  } catch (e) {
    wrong("an error: " + e.message, e.stack.split("\n")[1]);
  }
  for (const x of [h, second, other]) if (x) x.destroy();
}
for (const [, text] of Object.values(shortest)) console.log(text);
console.log(`${programs} programs, ${turns} turns, ${left} left early: a step with nothing to see. Wrong:`, JSON.stringify(kinds));
process.exit(Object.keys(kinds).length ? 1 : 0);
