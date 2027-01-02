// node every-order.mjs [changes of the server] [tabs] [starts of the server] [lines]: one browser with saved(), in every possible order of events.
// A tab that says "I know all up to 7" gets nothing older from the server any more. So that must be true, whatever it read on the disk or heard of
// other tabs before. This is a model of equal() and saved() in src/live, not the code itself. network.mjs runs the code.
//   OLD=1   as it was before December 29: finds what was wrong
const [, , CHANGES = 2, TABS = 3, STARTS = 1, LINES = 7] = process.argv.map(Number), { OLD } = process.env;
const bits = (at) => (at ? 2 ** (at - 1) - 1 : 0); // the changes up to this number. A server that has none yet says 1, and 0 is who never heard of one
// server: s: its start, n: how many changes it counted, has: which ones it has. disk: lines, the oldest first
// tab: s: the start that it knows (0: only its own), has, at, told, heard, q: the lines that it will hear of, l: those that it knows
const first = { s: 1, n: 0, has: 0, disk: [], tabs: [], opened: 0, names: 0 };

const post = (w, t, m, from = OLD ? t.told : Math.max(t.told, t.heard)) => {
  const line = { name: ++w.names, of: t.s, from, at: t.at, ...m };
  if (m.whole) (w.disk = w.disk.filter((x) => !t.l.includes(x.name))), (t.l = []);
  w.disk.push(line); t.l.push(line.name); t.told = t.at;
  for (const o of w.tabs) if (o !== t) o.q.push(line);
};
const whole = (w, t, hi) => post(w, t, { whole: 1, hi, has: t.has }, 0);
const hear = (w, t, m, reads) => {
  t.l.push(m.name);
  t.heard = Math.max(t.heard, m.at);
  if (m.of >= t.s) {
    if (!OLD && m.of > t.s) t.at = 0;
    if (m.whole && m.of > t.s) (t.has = m.has), (t.s = m.of); // replace()
    else t.has |= m.has;
    if (m.from <= t.at) t.at = Math.max(t.at, m.at);
  }
  if (m.hi && !reads) whole(w, t); // while it reads the disk it is not listening yet
};
/** The page hears all that is new, as if it had just said hello */
const ask = (w, t) => {
  if (t.s !== w.s) { t.s = w.s; t.has = w.has; t.at = w.n + 1; return whole(w, t); }
  const ops = w.has & ~bits(t.at), has = ops & ~t.has;
  t.has |= ops; t.at = w.n + 1;
  if (has) post(w, t, { has });
};
const open = (w) => { const t = { s: 0, has: 0, at: 0, told: 0, heard: 0, q: [], l: [] }; for (const m of w.disk) hear(w, t, m, true); w.opened++; w.tabs.push(t); whole(w, t, 1); };
const wrong = (w) => w.tabs.some((t) => t.s === w.s && w.has & bits(t.at) & ~t.has);

const moves = (w) => {
  const out = [], can = (what, fn) => out.push([what, fn]);
  if (w.n < CHANGES) can("the server has a change", (w) => { w.has |= 2 ** w.n++; });
  if (w.s < STARTS) { can("the server starts again", (w) => { w.s++; }); if (w.has) can("the server starts again without its last change", (w) => { w.s++; w.has &= bits(w.n); }); }
  if (w.opened < TABS) can("a tab is opened", open);
  w.tabs.forEach((t, i) => {
    if (w.tabs.length > 1 || w.opened < TABS) can(`tab ${i} is closed`, (w) => { w.tabs.splice(i, 1); });
    if (t.q.length) can(`tab ${i} hears of line ${t.q[0].name}`, (w) => { const t = w.tabs[i]; hear(w, t, t.q.shift()); });
    if (t.s !== w.s || t.at <= w.n) can(`tab ${i} hears the server`, (w) => ask(w, w.tabs[i]));
    if (t.l.length > 1) can(`tab ${i} writes all in one line`, (w) => whole(w, w.tabs[i]));
  });
  return out;
};
const copy = (w) => ({ ...w, disk: [...w.disk], tabs: w.tabs.map((t) => ({ ...t, q: [...t.q], l: [...t.l] })) }); // lines never change
/** States that differ only in the numbers of their lines are one */
const key = (w) => {
  const there = new Map(); w.disk.forEach((m) => there.set(m.name, there.size));
  const line = (m) => `${there.get(m.name) ?? "-"},${m.of},${m.from},${m.at},${m.has},${m.whole || 0}${m.hi || 0}`;
  return [w.s, w.n, w.has, w.opened, w.names, w.disk.map(line).join(" "), ...w.tabs.map((t) => [t.s, t.has, t.at, t.told, t.heard, t.q.map(line).join(" "), t.l.map((n) => there.get(n)).filter((n) => n !== undefined).sort().join("")].join("/")).sort()].join("|");
};
/** 53 bits of it are enough: with ten million states, two different ones look the same with a chance of 1 in 180 */
const hash = (s) => { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return 4294967296 * (2097151 & b) + (a >>> 0); };
const seen = new Set([hash(key(first))]);
let front = [[first, null]], steps = 0;
while (front.length) {
  const more = [];
  for (const e of front) for (const [what, fn] of moves(e[0])) {
    const w = copy(e[0]); fn(w);
    if (w.names > LINES) continue;
    const k = hash(key(w));
    if (seen.has(k)) continue;
    seen.add(k);
    const now = [w, [what, e[1]]];
    if (wrong(w)) {
      const story = []; for (let at = now[1]; at; at = at[1]) story.unshift(at[0]);
      console.log(`WRONG: a tab says that it knows more than it does, after ${steps + 1} steps\n  ` + story.join("\n  ")); process.exit(1);
    }
    more.push(now);
  }
  front = more; steps++;
  if (process.env.LOG) console.log(steps, front.length, seen.size);
}
console.log(`all right: ${seen.size} states, up to ${steps - 1} steps`);
