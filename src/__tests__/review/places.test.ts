// Random programs: objects that are at two places, move, are kept by the app and come back, with undo, two tabs and another person.
// Longer: MS=60000 SEED=1000 WHO=people npx vitest run src/__tests__/review/places.test.ts
import { expect, it } from "vitest";
import { flush, store } from "../../index";
import { history } from "../../history";
import { NODE } from "../../core/store/engine";
import { persist, sync } from "../../live";
import { serve } from "../../live/serve";
import { closeAll, device, later, open } from "../helpers/device";

const world = (names: string[], shared: string[], initial: () => any) => {
  const server: any = store(initial()), d = device(), pages: any = {}, known = new Set<string>(), odd: string[] = []; let quiet = 0;
  const hears = (m: string, f: () => void) => { for (const op of JSON.parse(m).ops || []) known.add(op[0] + " " + op[1]); quiet++; try { f(); flush(); } finally { quiet--; } };
  for (const name of names) {
    const up: string[] = [], down: string[] = [], s: any = store(initial()), h = history(s), tab = shared.includes(name) ? d.tab() : undefined;
    if (tab) later(persist(s, "app", tab.storage as any));
    const hearServer: any[] = [], hearPage: any[] = [];
    serve(server, { send: (t: string) => void down.push(t), addEventListener: (type: string, f: any) => type === "message" && hearServer.push(f) } as any);
    const link = sync(s, () => ({ readyState: 1, send: (t: string) => { up.push(t); for (const op of JSON.parse(t).ops || []) { const k = op[0] + " " + op[1]; if (!known.has(k) && quiet) odd.push(`${name} wrote ${JSON.stringify(op)}`); known.add(k); } }, addEventListener: (type: string, f: any) => type === "message" && hearPage.push(f) }) as any);
    later(link);
    pages[name] = { name, s, h, tab, link, kept: [], texts: [],
      toServer: () => { const m = up.shift(); if (m) hears(m, () => hearServer.forEach((f) => f({ data: m }))); return !!m; },
      toPage: () => { const m = down.shift(); if (m) hears(m, () => hearPage.forEach((f) => f({ data: m }))); return !!m; },
      hear: () => { const n = tab?.news.length; if (n) hears("{}", () => tab!.hear()); return !!n; } };
  }
  const all: any[] = Object.values(pages);
  const run = () => { let i = 0; for (let more = true; more && i < 999; i++) more = all.map((p) => [p.toServer(), p.toPage(), p.hear()]).flat().some(Boolean); if (i > 990) throw Error("never comes to rest"); };
  return { server, pages, all, run, d, odd };
};
const canon = (v: any) => JSON.stringify(v, (_, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
const bare = (v: any) => v?.[NODE]?.o ?? v;
const begin = () => ({ rows: [1, 2, 3].map((id) => ({ id, n: 0, one: null, box: { n: 0, in: { m: 0 } }, tags: ["t" + id], items: id === 1 ? [{ id: 11, n: 0, one: null, items: [] }] : [] })), ...(process.env.INNER ? { inner: store({ items: [{ id: 21, n: 0, one: null, box: { n: 1 }, tags: [], items: [] }], one: null }) } : {}), done: [], cart: { items: [], one: null }, picked: null, last: null, map: {} }) as any;
/** All in the store: rows, and where rows and lists can stand. */
const walk = (s: any) => {
  const rows: any[] = [], slots: [any, string][] = [], lists: [any, string][] = [], seen = new Map<any, number>();
  const look = (v: any): void => {
    if (!v || typeof v !== "object") return;
    seen.set(bare(v), (seen.get(bare(v)) || 0) + 1);
    if (seen.get(bare(v))! > 1 || seen.size > 400) return;
    if (Array.isArray(v)) return v.forEach(look);
    if (v.id !== undefined) rows.push(v);
    if ("one" in v) slots.push([v, "one"]);
    if (Array.isArray(v.items)) lists.push([v, "items"]);
    for (const k of Object.keys(v)) look(v[k]);
  };
  look(s);
  slots.push([s, "picked"], [s, "last"], [s.map, "a"], [s.map, "b"]);
  lists.push([s, "rows"], [s, "done"]);
  return { rows, slots, lists, seen };
};
const inside = (v: any, o: any, depth = 0): boolean => !!v && typeof v === "object" && (bare(v) === o || (depth < 30 && Object.values(bare(v)).some((x) => inside(x, o, depth + 1))));
type Step = [who: number, op: number, x: number, y: number, z: number];
let next = 1000;
export const play = (steps: Step[], people: boolean, says?: (t: string) => void): string | undefined => {
  next = 1000;
  const w = world(people ? ["a", "b", "c"] : ["a"], ["a", "b"], begin); w.run();
  let bad: string | undefined;
  const turn = (p: any) => {
    const before = canon(p.s), had = walk(p.s), kept = p.kept.filter((k: any) => had.seen.has(bare(k)));
    flush(); p.h.flush();
    const after = canon(p.s);
    if (before !== after) bad ??= `a turn of ${p.name} ends with other data\n ${before}\n ${after}`;
    const now = walk(p.s);
    for (const [o, n] of now.seen) if (n > 1) bad ??= `one object at ${n} places of ${p.name}: ${canon(o)}`;
    for (const k of kept) if (!now.seen.has(bare(k))) bad ??= `what ${p.name} has kept is not in the store any more: ${canon(k)}`;
    if (!people) {
      const j = p.h.currentIndex;
      if (p.text !== undefined && p.text !== after && j === p.at) { /* one step with the last? no: flush() ends it */ bad ??= "changed, but no step"; }
      p.texts[j] = after; p.text = after; p.at = j;
    }
  };
  if (!people) { w.pages.a.texts[0] = w.pages.a.text = canon(w.pages.a.s); w.pages.a.at = 0; }
  try {
    for (const [who, op, x, y, z] of steps) {
      if (bad) break;
      const p = w.all[who % w.all.length], { s, h, kept } = p, { rows, slots, lists } = walk(s), at = (l: any[], i: number) => l[i % l.length];
      const row = z % 2 && kept.length ? at(kept, x) : at(rows, x), [so, sk] = at(slots, y), [lo, lk] = at(lists, y), list = lo[lk], isList = Array.isArray(row);
      const name = (o: any, k: string) => (bare(o) === bare(s) ? "s" : bare(o) === bare(s.map) ? "s.map" : o.id === undefined ? "s.cart" : "#" + o.id) + "." + k;
      const say = (t: string) => says?.(`${p.name}: ${t}`), r = isList ? "kept list" : row && "#" + row.id + (z % 2 && kept.length ? " (kept)" : "");
      if (op === 0) { if (row && !isList) { row.n = ++next; say(`${r}.n = ${next}`); } }
      else if (op === 1) { if (rows[0]) { kept.push(at(rows, x)); say(`keep #${at(rows, x).id}`); } }
      else if (op === 2) { if (row && !isList && !inside(row, bare(so))) { so[sk] = row; say(`${name(so, sk)} = ${r}`); } }
      else if (op === 3) { if (row && !isList && !inside(row, bare(list)) && !list.some((q: any) => q.id === row.id)) { if (z % 4 < 2) list.push(row); else list.unshift(row); say(`${name(lo, lk)}.${z % 4 < 2 ? "push" : "unshift"}(${r})`); } }
      else if (op === 4) { if (list.length) { const i = x % list.length, [q] = list.splice(i, 1); kept.push(q); say(`keep ${name(lo, lk)}.splice(${i}, 1) = #${q.id}`); } }
      else if (op === 5) { const [to, k] = at(lists, x); if (!inside(list, bare(to)) && bare(to[k]) !== bare(list)) { to[k] = list; if (z % 4) lo[lk] = []; say(`${name(to, k)} = ${name(lo, lk)}${z % 4 ? `; ${name(lo, lk)} = []` : ""}`); } }
      else if (op === 6) { lo[lk] = z % 2 ? [...list].reverse() : list.filter((_: any, i: number) => i !== x % 3); say(`${name(lo, lk)} = ${z % 2 ? "reversed" : `without ${x % 3}`}`); }
      else if (op === 7) { const id = ++next, l = at(lists, x)[0][at(lists, x)[1]]; if (!inside(l, bare(list))) { list.push({ id, n: 0, one: null, items: l }); say(`${name(lo, lk)}.push(#${id} with items: ${name(...(at(lists, x) as [any, string]))})`); if (z % 3) { at(lists, x)[0][at(lists, x)[1]] = []; say("and that = []"); } } }
      else if (op === 8) { if (z % 2 && so !== s && bare(so) === bare(s.map)) delete so[sk]; else so[sk] = null; say(`${name(so, sk)} = null`); }
      else if (op === 9) { const id = ++next; list.push({ id, n: 0, one: null, items: [] }); say(`${name(lo, lk)}.push(new #${id})`); }
      else if (op === 10) { turn(p); say("----"); }
      else if (op === 11 || op === 12) {
        turn(p); if (bad) break;
        const i = h.currentIndex; if (op === 11) h.undo(); else h.redo(); flush(); say(op === 11 ? "undo" : "redo");
        if (!people) { const j = h.currentIndex, is = canon(s); if (is !== p.texts[j]) bad = `${op === 11 ? "undo" : "redo"} ${i} -> ${j} gives\n ${is}\n instead of\n ${p.texts[j]}`; p.text = is; p.at = j; if (j === h.length) p.texts.length = j + 1; }
      }
      else if (op === 16) { const q = at(rows, y); if (row && q && !isList) { const b = row.box; if (z % 5 === 0) delete row.box; else if (z % 5 === 1) q.box = b; else if (z % 5 === 2) { q.box = b; row.box = { n: ++next }; } else if (z % 5 === 3) q.box = { old: b, n: ++next }; else if (b) b.n = ++next; say(`${r}.box ${["gone", `also in #${q.id}`, `to #${q.id}, new here`, `inside of the new box of #${q.id}`, `.n = ${next}`][z % 5]}`); } }
      else if (op === 17) { const q = at(rows, y); if (row && q && !isList) { const t = (row.tags ??= []); if (z % 5 < 2) { if (!t.includes("t" + (y % 5))) t.push("t" + (y % 5)); } else if (z % 5 === 2) t.shift(); else if (z % 5 === 3) q.tags = t; else row.tags = t.filter((_: any, i: number) => i); say(`${r}.tags ${["+ t" + (y % 5), "+ t" + (y % 5), "shift", `also in #${q.id}`, "without the first"][z % 5]}`); } }
      else if (op === 13) { kept.push(list); say(`keep list ${name(lo, lk)}`); }
      else if (op === 14) { if (isList && !inside(row, bare(lo))) { lo[lk] = row; say(`${name(lo, lk)} = kept list`); } }
      else { w.all.forEach(turn); if (!people) { w.run(); continue; } if (z % 4 === 0) p.toServer(); else if (z % 4 === 1) p.toPage(); else if (z % 4 === 2) p.hear(); else w.run(); say(["to server", "to page", "hears tab", "all"][z % 4]); }
    }
    w.all.forEach(turn);
    if (!bad) {
      w.run();
      const texts = [["server", canon(w.server)], ...w.all.map((p: any) => [p.name, canon(p.s)]), ["after a reload", canon(open(w.d, begin()).s)]];
      if (new Set(texts.map((t) => t[1])).size > 1) bad = "not the same\n " + texts.map((t) => t.join(": ")).join("\n ");
      else if (w.all.some((p: any) => p.link.waiting)) bad = "somebody waits";
      else if (w.odd[0]) bad = "wrote what nobody did\n " + w.odd.join("\n ");
    }
  } catch (e: any) { bad = "throws " + String(e.stack).split("\n").slice(0, 5).join("\n"); }
  try { closeAll(); } catch {}
  return bad;
};
const kind = (b: string) => b.replace(/#?\d+/g, "").split("\n")[0].slice(0, 40).replace(/ of [abc].*| of $/, "");
it("places: random programs", () => {
  console.warn = () => {}; const errors: string[] = []; console.error = (...x: any[]) => void errors.push(x.map(String).join(" ").slice(0, 200));
  for (const people of [false, true]) {
    if (process.env.WHO && (process.env.WHO === "people") !== people) continue;
    const until = Date.now() + (+process.env.MS! || 60000), last = process.env.MS ? Infinity : 200, found = new Map<string, [number, Step[]]>(); let programs = 0;
    for (let seed = +process.env.SEED! || 1; seed <= last && Date.now() < until; seed++) {
      programs++;
      let r = seed * 7919 + 1; const int = (n: number) => Math.floor(((r = (r * 1103515245 + 12345) % 2147483648) / 2147483648) * n);
      const steps: Step[] = Array.from({ length: 3 + int(+process.env.LONG! || 16) }, () => [int(3), [0, 0, 1, 2, 2, 3, 3, 4, 5, 5, 6, 7, 8, 9, 10, 10, 10, 11, 12, 13, 14, 15, 15, 16, 16, 16, 17, 17][int(28)], int(1000), int(1000), int(1000)]);
      const b = play(steps, people);
      if (b) { const k = kind(b), had = found.get(k); if (!had || steps.length < had[1].length) found.set(k, [(had?.[0] || 0) + 1, steps]); else had[0]++; }
    }
    if (process.env.MS) console.log(people ? "PEOPLE" : "ALONE", { programs, wrong: [...found.values()].reduce((n, f) => n + f[0], 0), errors: [...new Set(errors)].slice(0, 5) });
    if (process.env.MS) for (const [k, [n, first]] of found) {
      let steps = first; const same = (l: Step[]) => { const b = play(l, people); return b && kind(b) === k; };
      for (let again = true; again; ) { again = false; for (let i = 0; i < steps.length; i++) { const less = steps.filter((_, j) => j !== i); if (same(less)) { steps = less; again = true; i--; } } }
      const lines: string[] = [], b = play(steps, people, (t) => lines.push(t));
      console.log(`=== ${n} x ${k}\n${lines.join("\n")}\n-> ${b!.slice(0, 1500)}`);
    }
    expect([...found.keys()]).toEqual([]);
  }
}, 120000);
it("rows = rows.filter(…) with 10,000 rows does not look for each row in the whole list", () => {
  const s: any = store({ rows: Array.from({ length: 10000 }, (_, id) => ({ id: "r" + id, n: 0 })) });
  persist(s, "x", device().tab().storage as any);
  flush();
  s.rows[1].n = 9;
  flush();
  const began = performance.now();
  s.rows = s.rows.filter((row: any) => row.id !== "r7");
  flush();
  expect(performance.now() - began).toBeLessThan(600); // about 50, and 1,200 before
  closeAll();
});
