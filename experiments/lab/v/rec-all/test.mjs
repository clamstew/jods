import { canon, copy, first, load, must, mutate, rng, row, size } from "../../records-kit.mjs";
const { log, store, json } = await load(`export { log } from "./v/rec-all/log.js"; export { store, json } from "jods";`);
const disk = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) }; }, tick = () => new Promise((d) => queueMicrotask(d));
let steps = 0;
for (let seed = 1; seed <= 300; seed++) { // alone: undo, redo, reload, replay
  const r = rng(seed); let id = 0; const next = () => ++id, a = first(r, next), s = store(copy(a)), d = disk(), l = log(s).save("k", d), seen = [canon(a)];
  for (let i = 0; i < 10; i++) { mutate(s, r, next); const n = l.all.length; l.flush(); if (l.all.length > n) seen.push(canon(json(s))); }
  let at = seen.length - 1; for (let i = 0; i < 20; i++, steps++) { if (r(3)) { if (l.undo()) at--; } else if (l.redo()) at++; must(canon(json(s)) === seen[at], "undo", seed, i, at, "\n" + canon(json(s)), "\n" + seen[at]); }
  must(canon(l.replay()) === canon(json(s)), "replay", seed); const s2 = store({}); log(s2).save("k", d); must(canon(json(s2)) === canon(json(s)), "reload", seed, "\n" + canon(json(s2)), "\n" + canon(json(s))); l.stop?.();
}
console.log("300 programs alone:", steps, "undos and redos, replay and reload right");
let undone = 0; for (let seed = 1; seed <= 300; seed++) { // two pages, both write, undo and save
  const r = rng(seed), q = [[], []], S = [], L = [], ds = [disk(), disk()], ch = [0, 1].map((i) => ({ postMessage: (m) => q[1 - i].push(m) })); let id = 0; const nx = (i) => () => "ab"[i] + ++id, a = first(r, nx(0));
  for (const i of [0, 1]) { S[i] = store(i ? {} : copy(a)); L[i] = log(S[i]).save("k", ds[i]).sync(ch[i], "ab"[i]); }
  const hear = async (i) => { if (q[i].length) { ch[i].onmessage({ data: q[i].shift() }); await tick(); } }, all = async () => { while (q[0].length || q[1].length) { await hear(0); await hear(1); } }; await all();
  for (let k = 0; k < 30; k++) { const i = r(2), w = r(5); if (w < 2) { mutate(S[i], r, nx(i)); await tick(); } else if (w === 2) { undone += L[i].undo(); } else await hear(i); }
  await all(); const x = canon(json(S[0])), y = canon(json(S[1])); must(x === y, "two pages", seed, "\n" + x, "\n" + y); for (const i of [0, 1]) { must(canon(L[i].replay()) === x, "replay 2", seed); const s2 = store({}); log(s2).save("k", ds[i]); must(canon(json(s2)) === x, "reload 2", seed); } }
console.log("300 programs on two pages:", undone, "undos in between: pages, disks and replays end equal");
{ const q = [], S = [store({ title: "old", rows: [row(1)] }), store({})], ch = [0, 1].map((i) => ({ postMessage: (m) => q.push([1 - i, m]) })), L = S.map((s, i) => log(s).sync(ch[i], "ab"[i])), all = async () => { while (q.length) { const [i, m] = q.shift(); ch[i].onmessage({ data: m }); await tick(); } }; await all();
  S[0].title = "mine"; S[0].rows[0].label = "mine"; await tick(); await all(); S[1].rows.unshift(row(2)); S[1].rows[1].label = "theirs"; await tick(); await all(); L[0].undo(); await all(); const t = json(S[1]); must(t.title === "old" && t.rows.length === 2 && t.rows[1].label === "theirs", "undo keeps theirs", t); console.log("undo takes back my title, keeps their row and their later edit"); }
const base = await size(`export { store, json, onUpdate } from "jods"`), on = async (x) => (await size(`export { store, json, onUpdate } from "jods"; ${x}`)) - base; void row;
console.log("size on top of jods: log", await on(`export { log } from "./v/rec-all/log.js"`), "| jods/history", await on(`export { history } from "jods/history"`), "persist", await on(`export { persist } from "jods/persist"`), "sync", await on(`export { sync } from "jods/sync"`), "all three", await on(`export { history } from "jods/history"; export { persist } from "jods/persist"; export { sync } from "jods/sync"`));
