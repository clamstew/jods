// A small test bench for jods/live: clocks per side, timers run by hand, wires that deliver when told.
export const T0 = 1_800_000_000_000, DAY = 864e5;
const real = Date.now; let now = T0, skew = 0;
Date.now = () => now + skew;
const timers = [];
const tick = async () => { for (let i = 0; i < 8; i++) await null; }; 
globalThis.setTimeout = (fn) => (timers.push(fn), timers.length);
export const as = (side, fn) => { const was = skew; skew = side.skew || 0; try { return fn(); } finally { skew = was; } };
export const pass = (ms) => (now += ms);
/** `side` runs `fn`, and sends what it wrote, all with its own clock */
export const act = async (side, fn) => { skew = side.skew || 0; try { fn(); await tick(); const run = timers.splice(0); for (const f of run) f(); await tick(); } finally { skew = 0; } };
/** Runs all timers (the throttle of each side) under the clock of the side that set them, and lets wires deliver */
export const settle = async (wires = []) => {
  for (let round = 0; round < 30; round++) { now += 1;
    await tick();
    const run = timers.splice(0); for (const fn of run) fn(); await tick();
    let moved = 0; for (const w of wires) moved += w.deliver(); await tick();
    if (!run.length && !moved && !timers.length) break;
  }
};
/** A wire between two sides. open=false holds messages back (they are lost, as on a closed socket). */
export const wire = (a, b) => {
  const q = [], ends = [a, b].map((side, i) => {
    const on = {}, end = { side, readyState: 1, send(text) { w.log.push([side.name, text]); q.push([1 - i, text]); },
      addEventListener: (t, fn) => (on[t] = (e) => as(side, () => fn(e))), removeEventListener() {}, on };
    return end;
  });
  const w = { ends, log: [], deliver() { const all = q.splice(0); for (const [to, data] of all) ends[to].on.message?.({ data }); return all.length; },
    one() { const m = q.shift(); if (m) ends[m[0]].on.message?.({ data: m[1] }); return !!m; },
    close() { ends.forEach((e) => (e.readyState = 3)); q.length = 0; }, open() { ends.forEach((e) => (e.readyState = 1)); ends.forEach((e) => e.on.open?.()); } };
  return w;
};
export const show = (label, ...sides) => console.log(label.padEnd(34), sides.map((s) => s.name + ": " + JSON.stringify(s.view ? s.view(s.store) : s.store)).join("   "));
