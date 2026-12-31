import { it } from "vitest";
import { closeAll } from "../helpers/device";
import { world } from "./nobody.test";
const replay = (log: string[]) => {
  const w = world(["a", "b", "c"], ["a", "b"], () => ({ boards: [] })); w.run();
  for (const l of log) {
    let m; const p = w.pages[l[0]], find = (s: any, id: string) => s.boards.findIndex((x: any) => x.id === id);
    if (l === "all") w.run();
    else if ((m = /^(\w) -> server/.exec(l))) w.pages[m[1]].toServer();
    else if ((m = /^server -> (\w)/.exec(l))) w.pages[m[1]].toPage();
    else if (l.includes("hears")) p.hear();
    else if (l.endsWith("undo") && !l.includes("+undo")) p.act((_: any, h: any) => h.undo());
    else if (l.endsWith("redo")) p.act((_: any, h: any) => h.redo());
    else if ((m = /add (r\d+)/.exec(l))) p.act((s: any) => s.boards.push({ id: m![1], due: "", list: [], tags: [] }));
    else if ((m = /: (r\d+)\.due = (\d+)/.exec(l))) p.act((s: any) => { const i = find(s, m![1]); if (i >= 0) s.boards[i].due = "d" + m![2]; });
    else if ((m = /: (r\d+)\.list \+ (i\d+)/.exec(l))) p.act((s: any) => { const i = find(s, m![1]); if (i >= 0) s.boards[i].list.push({ id: m![2], text: "" }); });
    else if ((m = /: delete (r\d+)/.exec(l))) p.act((s: any) => { const i = find(s, m![1]); if (i >= 0) s.boards.splice(i, 1); });
    else throw Error(l);
  }
  w.run(); w.run();
  const out = [w.all.map((p: any) => p.link.waiting), new Set([w.server, ...w.all.map((p: any) => p.s)].map((s) => JSON.stringify(s))).size, w.server.boards.length && JSON.stringify(w.server)];
  closeAll();
  return out;
};
it("shrink", () => {
  let log = ["c: add r1", "b: redo", "server -> a", "a hears the other tab", "all", "c: r1.list + i6", "a: undo", "b: r1.due = 8", "b: r1.due = 9", "c: undo", "b: delete r1", "b: undo", "b: redo", "b: undo", "b: r1.list + i15", "c -> server", "server -> a", "all"];
  const wrong = (l: string[]) => (replay(l)[0] as number[]).some(Boolean);
  console.log(JSON.stringify(replay(log)));
  for (let again = true; again; ) { again = false; for (let i = 0; i < log.length; i++) { const less = log.filter((_, k) => k !== i); if (wrong(less)) { log = less; again = true; i--; } } }
  console.log(JSON.stringify(log), JSON.stringify(replay(log)));
});
