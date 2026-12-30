import { describe, expect, it } from "vitest";
import { flush, json, store } from "../..";
import { draft, type Change } from "../../draft";
import { history } from "../../history";

// Random programs: a board and its draft are changed, together or one of them, and changes are accepted or rejected.
// After each step `follows()` says what has to be in the draft, worked out from what was there before.
const seeded = (seed: number) => (n: number) => {
  seed = (seed * 1103515245 + 12345) & 0x7fffffff;
  return (seed >> 8) % n;
};
const plain = (v: any): any => JSON.parse(JSON.stringify(json(v)));
const same = (a: any, b: any) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));
/** Keys in any order */
const sorted = (v: any): any => (Array.isArray(v) ? v.map(sorted) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v);
const isObject = (v: any) => v && typeof v === "object" && !Array.isArray(v);
const idOf = (row: any) => (isObject(row) ? row.id : row);
const isRows = (v: any) => Array.isArray(v) && v.every((row) => idOf(row) !== undefined) && new Set(v.map(idOf)).size === v.length;

/** What the draft has to be: `own` before, and the board went from `was` to `now`. The order of rows is looked at by itself. */
function follows(was: any, own: any, now: any, is: any, at = "it"): string | undefined {
  if (isObject(was) && isObject(own) && isObject(now)) {
    if (!isObject(is)) return `${at} is no object any more`;
    for (const k of new Set([was, own, now, is].flatMap((o) => Object.keys(o)))) {
      const wrong = follows(was[k], own[k], now[k], is[k], `${at}.${k}`);
      if (wrong) return wrong;
    }
    return;
  }
  if (at !== "it.points" && [was, own, now].every(isRows)) {
    if (!isRows(is)) return `${at} has rows twice: ${JSON.stringify(is)}`;
    const [w, o, n, i] = [was, own, now, is].map((list: any[]) => new Map(list.map((row) => [idOf(row), row])));
    for (const id of new Set([...w.keys(), ...o.keys(), ...n.keys(), ...i.keys()])) {
      // Whose word counts: who has changed something about it. The draft, if both did, but what is gone from the board is gone
      const has = o.has(id) === w.has(id) ? n.has(id) : o.has(id);
      if (has !== i.has(id)) return `${at}: row ${id} is ${i.has(id) ? "" : "not "}there`;
      if (has && isObject(i.get(id))) {
        const wrong = o.has(id) && n.has(id) ? follows(w.get(id), o.get(id), n.get(id), i.get(id), `${at}[${id}]`) : same(i.get(id), (o.has(id) ? o : n).get(id)) ? "" : `${at}: row ${id} is not what it was`;
        if (wrong) return wrong;
      }
    }
    const both = (a: Map<any, any>, b: Map<any, any>) => [...a.keys()].filter((id) => b.has(id)).join();
    const moved = both(w, o) !== both(o, w), first = moved ? o : n;
    if (both(i, first) !== both(first, i)) return `${at}: order ${[...i.keys()]}, but ${moved ? "the draft" : "the board"} has ${[...first.keys()]}`;
    return;
  }
  if (!same(is, same(own, was) ? now : own)) return `${at} is ${JSON.stringify(is)}, was ${JSON.stringify(was)}, draft ${JSON.stringify(own)}, board ${JSON.stringify(now)}`;
}

function program(seed: number) {
  const r = seeded(seed), log: string[] = [];
  let next = 0;
  const row = (): any => ({ id: ["n" + ++next, 100 + ++next][r(2)], text: "t" + r(5), ...(r(2) ? { sub: [{ id: 1, t: 0 }, { id: 2, t: 0 }] } : {}), ...(r(2) ? { meta: { a: 1 } } : {}) });
  const board: any = store({ title: "a", tags: ["red", "blue"], points: [1, 1, 2], when: "0", tasks: Array.from({ length: r(6) }, row) });
  const plan = draft<any>(board), undo = history(board);
  const change = (s: any) => {
    const { tasks } = s, i = r(tasks.length || 1), t = tasks[i];
    return [
      () => (s.title = "abc"[r(3)]),
      () => (s.when = String(r(3))),
      () => (r(2) ? (s.extra = r(3)) : delete s.extra),
      () => s.tags.includes("green") || s.tags.splice(r(3), 0, "green"),
      () => s.tags.splice(r(3), 1),
      () => (s.points[r(4)] = r(3)),
      () => tasks.splice(r(tasks.length + 1), 0, row()),
      () => tasks.splice(i, 1),
      () => t && (t.text = "t" + r(5)),
      () => t && tasks.splice(r(tasks.length), 0, tasks.splice(i, 1)[0]),
      () => tasks.length > 1 && (r(2) ? tasks.reverse() : tasks.sort((a: any, b: any) => (a.text < b.text ? -1 : 1))),
      () => t?.meta && (r(2) ? (t.meta.b = r(3)) : r(2) ? delete t.meta : (t.meta.a = r(3))),
      () => t?.sub && (r(3) ? t.sub[0] && (t.sub[0].t = r(4)) : r(2) ? t.sub.push({ id: ++next, t: 0 }) : t.sub.reverse()),
      // An agent gives the whole list back, as new objects
      () => (s.tasks = plain(tasks).filter(() => r(5)).map((x: any) => (r(3) ? x : { ...x, text: "t" + r(5) }))),
    ][r(14)]();
  };
  const say = (wrong: string | undefined, step: string) => {
    if (wrong) throw Error(`seed ${seed}, ${log.length} steps, ${step}: ${wrong}\n${log.slice(-3).join("\n")}`);
  };
  let asked: any;
  for (let step = 0; step < 12; step++) {
    const was = plain(board), own = plain(plan.store), what = r(12), rows = new Map(plan.store.tasks.map((x: any) => [x.id, x]));
    log.push(JSON.stringify({ what, was, own }));
    if (what < 4) {
      for (let n = r(3); n >= 0; n--) change(plan.store);
      say(same(plain(board), was) ? "" : "the board has changed", "only the draft");
      const mine = plain(plan.store);
      flush();
      say(same(plain(board), was) && same(plain(plan.store), mine) ? "" : "a flush has changed something", "only the draft");
    } else if (what < 7) {
      if (what === 6) change(plan.store); // both in one turn
      const mine = plain(plan.store);
      for (let n = r(3); n >= 0; n--) change(board);
      const now = plain(board);
      flush();
      say(same(plain(board), now) ? "" : "the draft has changed the board", "board");
      say(follows(was, mine, now, plain(plan.store)), "board");
      if (what < 6) for (const x of plan.store.tasks) say(!rows.has(x.id) || rows.get(x.id) === x ? "" : `row ${x.id} is another object`, "board");
    } else if (what < 9) {
      // One change, taken or not: it is gone, all others are still there, and nothing else has changed
      const all: Change[] = plan.changes, one = all[r(all.length || 1)], yes = !!r(2);
      if (!one) continue;
      const others = (list: Change[]) => list.map((c) => c.kind + c.path.join()).sort().join(" "), left = others(all.filter((c) => c !== one));
      plan[yes ? "accept" : "reject"](one);
      flush();
      const text = `${yes ? "accept" : "reject"} ${one.kind} ${one.path}`;
      say(others(plan.changes) === left ? "" : `left ${others(plan.changes)}, not ${left}`, text);
      say(same(plain(yes ? plan.store : board), yes ? own : was) ? "" : "the other side has changed", text);
      if (yes) {
        undo.undo();
        say(same(plain(board), was) ? "" : "undo does not give back what was there", text);
      }
    } else if (what > 9) {
      // An agent gets the data, and answers some steps later. Its changes count, and else what is there now
      if (!asked || r(3)) {
        asked = json(plan.store);
        continue;
      }
      const its: any = store(plain(asked));
      for (let n = r(4); n >= 0; n--) change(its);
      const answer = plain(its), before = JSON.stringify([asked, answer]);
      plan.propose(answer, asked);
      say(follows(plain(asked), answer, own, plain(plan.store)), "an answer");
      say(JSON.stringify([asked, answer]) === before ? "" : "the answer or the question has changed", "an answer");
      const mine = plain(plan.store);
      flush();
      say(same(plain(board), was) && same(plain(plan.store), mine) ? "" : "a flush has changed something", "an answer");
      asked = undefined;
    } else {
      const yes = r(2), target = yes ? own : was;
      plan[yes ? "accept" : "reject"]();
      say(same(plain(board), target) && same(plain(plan.store), target) && !plan.changes.length ? "" : `board ${JSON.stringify(plain(board))} draft ${JSON.stringify(plain(plan.store))}`, yes ? "accept all" : "reject all");
      flush();
      say(same(plain(board), target) && same(plain(plan.store), target) && !plan.changes.length ? "" : "after the flush", yes ? "accept all" : "reject all");
    }
  }
  plan.end();
}

describe("a draft, random programs", () => {
  it("has the board's changes and its own, and each change is taken or not by itself", () => {
    const from = +(process.env.SEED || 1), runs = +(process.env.RUNS || 400), wrong: string[] = [];
    for (let seed = from; seed < from + runs; seed++) {
      try {
        program(seed);
      } catch (e: any) {
        wrong.push(e.message);
      }
    }
    if (wrong[0]) console.log(`${wrong.length} of ${runs} wrong. ${wrong.sort((a, b) => +a.match(/, (\d+) steps/)![1] - +b.match(/, (\d+) steps/)![1]).slice(0, 3).join("\n")}`);
    expect(wrong.length).toBe(0);
  }, 200_000);
});
