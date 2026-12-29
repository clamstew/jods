// node scripts/trial/undo.mjs [dist] [seconds] [first seed], env THROTTLE=300: random turns of writes, undo, redo, travelTo() and flush() against a list of JSON texts. One turn is one step. Also: does a subscriber see what is there now?
import { resolve } from "node:path"; const [dist = "dist", sec = 10, seed0 = 1] = process.argv.slice(2), d = resolve(dist);
const { store, onUpdate } = await import(d + "/index.js"), { history } = await import(d + "/history.js");
const tick = () => new Promise((f) => setTimeout(f, 0)), micro = async () => { for (let i = 0; i < 3; i++) await null; };
// The same values, whatever the order of the keys
const norm = (text) => JSON.stringify(JSON.parse(text), (k, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
let n = 0, seed, wrong = 0, ghost = 0, steps = 0, order = 0; const T = +(process.env.THROTTLE || 0); let clock = 1e6, went = 0, joined = 0, back = 0; Date.now = () => clock; const end = performance.now() + sec * 1000;
const rnd = (k) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed >> 8) % k; };
for (let id = +seed0; performance.now() < end; id++) {
  seed = id * 7919 + 1; let c = 0; const make = (depth = 0) => (rnd(3) || depth > 2 ? { id: ++c, t: "x" + rnd(5), ...(rnd(3) ? {} : { list: Array.from({ length: rnd(4) }, () => make(depth + 1)) }) } : { id: ++c, sub: { a: rnd(9), b: null } });
  const s = store({ n: 0, items: Array.from({ length: rnd(5) }, () => make()), by: {}, sel: null }), h = history(s, { maxEntries: 1000, ...(T ? { throttleMs: T } : {}) }), model = [JSON.stringify(s)]; let at = 0, seen, since = -1, unseen = false; const log = [];
  onUpdate(s, () => { seen = JSON.stringify(s); });
  let can; onUpdate(s, () => { void s.n; can = [h.canUndo, h.canRedo]; });
  const objects = () => { const out = [], look = (o) => { if (typeof o !== "object" || !o || out.includes(o)) return; out.push(o); for (const k of Object.keys(o)) look(o[k]); }; look(s); return out; }, kept = [];
  const write = () => {
    const all = objects(), o = kept.length && !rnd(12) ? kept[rnd(kept.length)] : all[rnd(all.length)]; if (!rnd(6)) kept.push(o);
    if (Array.isArray(o)) { const w = rnd(9), a = rnd(o.length + 1), b = rnd(o.length + 1);
      if (w < 2) o.push(make()); else if (w === 2) o.splice(a, rnd(3)); else if (w === 3) o.splice(a, rnd(2), make(), make()); else if (w === 4) o.reverse(); else if (w === 5) o.sort((x, y) => (x.id % 7) - (y.id % 7)); else if (w === 6 && o.length > 1) { const x = o[a % o.length], y = o[b % o.length]; o[a % o.length] = y; o[b % o.length] = x; } else if (w === 7) o.length = a; else if (o.length) o[a % o.length] = make();
      log.push(["list", w, a, b]); return; }
    const w = rnd(8), key = ["n", "t", "id", "sel", "k" + rnd(3)][rnd(5)];
    if (w < 4) o[key] = rnd(4); else if (w === 4) delete o[key]; else if (w === 5) o[key] = make(); else if (w === 6) o[key] = all[rnd(all.length)] === s ? 1 : JSON.parse(JSON.stringify(all[rnd(all.length)] ?? null)); else Object.assign(o, { t: "y" + rnd(3), [key]: rnd(3) });
    log.push(["object", w, key]);
  };
  try {
    for (let turn = 0; turn < 12; turn++) {
      const w = rnd(11), idx = h.currentIndex; clock += rnd(200);
      if (w < 6) { for (let i = 1 + rnd(3); i--; ) write(); if (rnd(4)) await micro(); else void h.canUndo; const now = JSON.stringify(s); if (!rnd(5)) await tick();
        // A turn may be several steps for the model only when it was closed: one turn, one step
        await micro(); const j = JSON.stringify(s); if (norm(j) !== norm(model[at])) { if (T && since >= 0 && clock - since < T) { model.length = at + 1; model[at] = j; joined++; if (norm(j) === norm(model[at - 1])) { back++; break; } } else { model.length = ++at; model.push(j); since = clock; } } else if (model[at] = j, h.currentIndex > idx) { model.length = at + 1; ghost++; if (process.env.SHOW) console.log(id, 'an invisible step in turn', turn, 'at', clock); if (T) break; } }
      else if (w === 10) { h.flush(); since = -1; log.push('flush'); }
      else if (w === 9 && !unseen) { // with a step that nobody can see, the model counts differently
        const to = rnd(model.length + 2) - 1; h.travelTo(to); at = Math.max(0, Math.min(model.length - 1, to)); since = -1; went++; log.push('travelTo ' + to); }
      else if (w < 8) { since = -1; h.undo(); if (at) at--; log.push("undo"); }
      else { since = -1; h.redo(); if (at < model.length - 1) at++; log.push("redo"); }
      const j = JSON.stringify(s); steps++;
      if (j !== model[at] && norm(j) === norm(model[at])) { order++; model[at] = j; }
      if (j !== model[at]) { wrong++; if (wrong < 4) console.log(id, "wrong at turn", turn, JSON.stringify(log).slice(0, 600), "\n is", j.slice(0, 300), "\n not", model[at].slice(0, 300)); break; }
      if (h.currentIndex !== at) unseen = true;
      const g = h.currentIndex !== at || h.canUndo !== at > 0 || h.canRedo !== at < model.length - 1;
      await micro(); if (seen !== JSON.stringify(s)) { wrong++; if (wrong < 4) console.log(id, "the subscriber has an old state", JSON.stringify(log).slice(0, 500)); break; }
      if (!g && (can[0] !== at > 0 || can[1] !== at < model.length - 1)) { wrong++; if (wrong < 4) console.log(id, "canUndo is old", can, at, model.length, JSON.stringify(log).slice(0, 500)); break; }
    }
  } catch (e) { wrong++; if (wrong < 4) console.log(id, e.stack.slice(0, 500), JSON.stringify(log).slice(0, 400)); }
  h.destroy(); n++;
}
console.log(`${n} programs, ${steps} turns, ${wrong} wrong, ${order} times another order of keys, ${ghost} turns with a step more than there is to see, ${went} times travelTo(), ${joined} turns joined to the step before, ${back} programs left out: a joined step that shows nothing`);
