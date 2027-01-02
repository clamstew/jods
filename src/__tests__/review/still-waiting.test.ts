import { afterEach, expect, it } from "vitest";
import { flush, store } from "../../index";
import { history } from "../../history";
import { persist, sync } from "../../live";
import { serve } from "../../live/serve";
import { closeAll, device, later } from "../helpers/device";
afterEach(closeAll);

/** A world: one server, tabs a and b on one device, c on another. Messages arrive when `run` says so. */
const world = (names: string[], shared: string[], initial: () => any) => {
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


it("server.waiting is 0 again when the server has everything", () => {
  const w = world(["tab1", "tab2", "other"], ["tab1", "tab2"], () => ({ cards: [{ id: "x", list: [] }] })), { tab2, other } = w.pages;
  w.run();
  other.act((s: any) => s.cards[0].list.push({ id: "i" })); // somebody else adds a line in a card, and takes that back
  other.act((_: any, h: any) => h.undo());
  tab2.act((s: any) => s.cards.splice(0, 1)); // at the same time the card is deleted, and that is taken back
  tab2.act((_: any, h: any) => h.undo());
  other.toServer(); // only the first of the two
  w.run();
  w.run();
  expect(w.all.map((p: any) => JSON.stringify(p.s))).toEqual(Array(3).fill(JSON.stringify(w.server)));
  expect(w.all.map((p: any) => [p.name, p.link.waiting])).toEqual([["tab1", 0], ["tab2", 0], ["other", 0]]);
});
