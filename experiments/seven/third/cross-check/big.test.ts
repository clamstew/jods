import { it } from "vitest";
import { flush, store } from "../../index";
import { persist, sync } from "../../live";
import { closeAll, device } from "../helpers/device";
const rows = (n: number) => Array.from({ length: n }, (_, id) => ({ id: "r" + id, n: 0, tags: ["a", "b"], box: { x: 1, y: { z: 2 } } }));
it("big", () => {
  console.warn = () => {};
  const out: string[] = [];
  for (const n of [1000, 10000]) for (const [what, go] of Object.entries({
    "one change in a row (to compare)": (s: any) => { s.rows[5].n++; },
    "s.done = s.rows; s.rows = []": (s: any) => { s.done = s.rows; s.rows = []; },
    "a row moves to the end": (s: any) => { s.rows.push(...s.rows.splice(3, 1)); },
    "a row goes to the other list": (s: any) => { s.done.push(...s.rows.splice(3, 1)); },
    "rows = rows.filter(all)": (s: any) => { s.rows = s.rows.filter(() => true); },
    "rows = rows.filter(all but one)": (s: any) => { s.rows = s.rows.filter((r: any) => r.id !== "r7"); },
    "reverse()": (s: any) => { s.rows.reverse(); },
    "into a new object": (s: any) => { s.map.x = { list: s.rows }; s.rows = []; },
    "picked = a row (at two places)": (s: any) => { s.picked = s.rows[9]; },
    "all rows at two places": (s: any) => { s.done = [...s.rows]; },
    "20 turns, each moves one row": (s: any) => { for (let i = 0; i < 20; i++) { s.rows.push(...s.rows.splice(3, 1)); flush(); } },
    "20 turns, there and back": (s: any) => { for (let i = 0; i < 20; i++) { [s.rows, s.done] = [s.done, s.rows]; flush(); } },
  })) {
    const s: any = store({ rows: rows(n), done: [], map: {}, picked: null }), d = device(); persist(s, "x", d.tab().storage as any); flush();
    s.rows[1].n = 9; flush();
    const t = performance.now(); go(s); flush(); const ms = performance.now() - t;
    out.push(`${String(n).padStart(6)} ${what.padEnd(36)} ${ms.toFixed(0)} ms`); closeAll();
  }
  console.log(out.join("\n"));
}, 100000);
