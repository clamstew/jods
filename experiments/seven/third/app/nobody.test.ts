import { afterEach, expect, it } from "vitest";
import { flush, json, store } from "../../index";
import { history } from "../../history";
import { persist, sync } from "../../live";
import { serve } from "../../live/serve";
import { closeAll, device, later } from "../helpers/device";
afterEach(closeAll);

/** A world: one server, tabs a and b on one device, c on another. Messages arrive when `run` says so. */
export const world = (names: string[], shared: string[], initial: () => any) => {
  const server: any = store(initial()), d = device(), pages: any = {}, seen = new Set<string>(), odd: string[] = [];
  let acting = "";
  for (const name of names) {
    const up: string[] = [], down: string[] = [], s: any = store(initial()), h = history(s), tab = shared.includes(name) ? d.tab() : undefined;
    if (tab) later(persist(s, "app", tab.storage as any));
    const hearServer: any[] = [], hearPage: any[] = [];
    serve(server, { send: (t: string) => void down.push(t), addEventListener: (type: string, f: any) => type === "message" && hearServer.push(f) } as any);
    const link = sync(s, () => ({ readyState: 1, send: (t: string) => {
      up.push(t);
      for (const op of JSON.parse(t).ops || []) { const k = op[0] + " " + op[1]; if (!seen.has(k) && acting !== name) odd.push(`${name} wrote ${JSON.stringify(op)} while ${acting}`); seen.add(k); }
    }, addEventListener: (type: string, f: any) => type === "message" && hearPage.push(f) }) as any);
    later(link);
    pages[name] = { name, s, h, tab, link, up, down,
      toServer: () => { const m = up.shift(); if (m) { acting = "server"; for (const op of JSON.parse(m).ops || []) seen.add(op[0] + " " + op[1]); hearServer.forEach((f) => f({ data: m })); flush(); } return !!m; },
      toPage: () => { const m = down.shift(); if (m) { acting = `it heard ${m}`; for (const op of JSON.parse(m).ops || []) seen.add(op[0] + " " + op[1]); hearPage.forEach((f) => f({ data: m })); flush(); } return !!m; },
      hear: () => { const n = tab?.news.length; acting = "the other tab said something"; tab?.hear(); return !!n; },
      act: (f: (s: any, h: any) => void) => { acting = name; f(s, h); flush(); acting = ""; } };
  }
  const all: any[] = Object.values(pages);
  const run = () => { for (let i = 0, more = true; more && i < 999; i++) more = all.map((p) => [p.toServer(), p.toPage(), p.hear()]).flat().some(Boolean); };
  return { server, pages, all, run, odd };
};
const rng = (seed: number) => () => ((seed = (seed * 1103515245 + 12345) % 2147483648), seed / 2147483648);

it("nobody writes what nobody did, and nobody waits at the end", () => {
  const first: any[] = [], until = Date.now() + (+process.env.MS! || 20000);
  let programs = 0, wrong = 0;
  for (let seed = +process.env.SEED! || 1; Date.now() < until; seed++) {
    programs++;
    const rnd = rng(seed * 7919), pick = (a: any[]) => a[Math.floor(rnd() * a.length)];
    const w = world(["a", "b", "c"], ["a", "b"], () => ({ boards: [] })); w.run();
    let n = 0; const log: string[] = [];
    const steps = 4 + Math.floor(rnd() * 14);
    for (let i = 0; i < steps && !w.odd.length; i++) {
      const p = pick(w.all), r = rnd(), k = ++n;
      const say = (what: string, f: any) => { log.push(`${p.name}: ${what}`); p.act(f); };
      const card = pick(p.s.boards)?.id, at = (s: any) => s.boards.findIndex((x: any) => x.id === card);
      if (r < 0.12) say(`add r${k}`, (s: any) => s.boards.push({ id: "r" + k, due: "", list: [], tags: [] }));
      else if (r < 0.32 && card) say(`${card}.due = ${k}`, (s: any) => (s.boards[at(s)].due = "d" + k));
      else if (r < 0.36 && card) { const t = pick(["x", "y", "z"]); say(`${card} tag ${t}`, (s: any) => { const l = s.boards[at(s)].tags, i = l.indexOf(t); if (i < 0) l.push(t); else l.splice(i, 1); }); }
      else if (r < 0.43 && card) say(`${card}.list + i${k}`, (s: any) => s.boards[at(s)].list.push({ id: "i" + k, text: "" }));
      else if (r < 0.47 && card) say(`delete+undo ${card}`, (s: any, h: any) => { flush(); h.flush(); s.boards.splice(at(s), 1); flush(); h.flush(); h.undo(); });
      else if (r < 0.52 && card) say(`delete ${card}`, (s: any) => s.boards.splice(at(s), 1));
      else if (r < 0.64) say("undo", (_: any, h: any) => h.undo());
      else if (r < 0.7) say("redo", (_: any, h: any) => h.redo());
      else if (r < 0.8) { log.push(`${p.name} -> server`); p.toServer(); }
      else if (r < 0.88) { log.push(`server -> ${p.name}`); p.toPage(); }
      else if (r < 0.94) { log.push(`${p.name} hears the other tab`); p.hear(); }
      else { log.push("all"); w.run(); }
    }
    if (!w.odd.length) { w.run(); log.push("all"); }
    const texts = [w.server, ...w.all.map((p: any) => p.s)].map((s) => JSON.stringify(json(s)));
    const waits = w.all.map((p: any) => p.link.waiting);
    if (w.odd.length || new Set(texts).size > 1 || waits.some(Boolean)) { wrong++; first.push({ seed, log, odd: w.odd.slice(0, 2), waits, texts: new Set(texts).size > 1 ? texts : 1 }); }
    closeAll();
  }
  first.sort((a, b) => a.log.length - b.log.length);
  console.log({ programs, wrong }); for (const f of first.slice(0, 3)) console.log(JSON.stringify(f, null, 1).slice(0, 2500));
  expect(wrong).toBe(0);
}, 60000);
