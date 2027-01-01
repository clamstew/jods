// What was deleted stays away, also when nobody remembers any more that it was there: a page forgets all but the last 999 deletions
import { afterEach, describe, expect, it } from "vitest";
import { history } from "../../history";
import { flush, store } from "../../index";
import { sync } from "../../live";
import { all, record } from "../../live/changes";
import { serve } from "../../live/server";
import { closeAll, device, later, open } from "../helpers/device";

afterEach(closeAll);
const row = (id: string, t = "text") => ({ id, t });
const put = (n: number, id: string, who = "ann"): any => [n, who, ["rows", [id]], row(id), 0];
const gone = (n: number, id: string, who = "bob"): any => [n, who, ["rows", [id], true], 0];

describe("another tab says it by hand", () => {
  /** A tab that knows all that the server "srv" said up to 40, and what other tabs tell it. */
  const tab = () => {
    const s: any = store({ rows: [] }), said: any[] = [];
    let hear: any;
    const link: any = { postMessage: (text: string) => said.push(JSON.parse(text)), addEventListener: (type: string, fn: any) => type === "message" && (hear = fn) };
    later(sync(s, link));
    const tell = (m: object) => (hear({ data: JSON.stringify({ of: "srv", ...m }) }), flush(), s.rows.map((x: any) => x.id));
    tell({ all: 1, sure: [[0, "srv", [], { rows: [] }], put(39, "a")], ops: [], from: 0, at: 40, to: 40 });
    return { s, said, tell };
  };

  it("what is older than what this tab knows was deleted since", () => {
    const { tell } = tab();
    expect(tell({ all: 1, sure: [[0, "srv", [], { rows: [] }], put(22, "old")], ops: [], from: 0, at: 30, to: 30 })).toEqual(["a"]);
    // and this is new
    expect(tell({ sure: [put(41, "b")], from: 40, at: 42, to: 42 })).toEqual(["a", "b"]);
  });

  it("what the other tab has from the server, and the server has not told this one yet", () => {
    const { s, said, tell } = tab();
    // It does not have all up to 45 itself, but heard of something up to there
    expect(tell({ all: 1, sure: [[0, "srv", [], { rows: [] }], put(43, "new")], ops: [], from: 0, at: 30, to: 45 })).toEqual(["a", "new"]);
    // This one says so too
    s.rows.push(row("own"));
    flush();
    expect(said.at(-1)).toMatchObject({ at: 40, to: 45 });
  });

  it("the row is not with the server yet, but that it is gone is", () => {
    const { tell } = tab(), ids = Array.from({ length: 2100 }, (_, i) => "r" + i);
    expect(tell({ all: 1, sure: [[0, "srv", [], { rows: [] }], put(39, "a"), ...ids.map((id, i) => gone(30 + i / 1e4, id))], ops: ids.map((id, i) => put(20 + i / 1e4, id)), from: 0, at: 40, to: 40 })).toEqual(["a"]);
  });

  it("a file from before the last start of the server: its row waits, and it is gone there", () => {
    const { s, tell } = tab();
    // The server has started again, and it has forgotten what was deleted long ago
    tell({ of: "tom", all: 1, sure: [[0, "tom", [], { rows: [] }], put(39, "a")], ops: [], from: 0, at: 50, to: 50 });
    expect(tell({ all: 1, sure: [[0, "srv", [], { rows: [] }], gone(30, "old"), gone(20, "again")], ops: [put(29, "old"), put(28, "again"), put(27, "new")], from: 0, at: 40, to: 40 })).toEqual(["a", "again", "new"]);
    expect([...record(s).wait].map((op) => op[2][1][0])).toEqual(["again", "new"]);
  });

  it("the server has what this tab waits for", () => {
    const { s, said, tell } = tab(), waits = () => (tell({ hi: 1, ops: [], from: 0, at: 0, to: 40 }), said.at(-1).ops.map((op: any) => op[2]));
    s.rows.push(row("b"));
    flush();
    const [b] = said.at(-1).ops;
    s.rows.pop();
    flush();
    const [end] = said.at(-1).ops;
    expect(waits()).toEqual([b[2], end[2]]);
    // Another tab hears first that it is gone, and then that the server has it. That is no news for the server, so it does not count any further
    tell({ sure: [end], from: 40, at: 42, to: 42 });
    expect(waits()).toEqual([b[2]]);
    tell({ sure: [b, end], from: 42, at: 42, to: 42 });
    expect(waits()).toEqual([]);
  });

  it("another tab brings a row back: the server may not know any more what was in it, so it hears of that too", () => {
    const { s, said, tell } = tab();
    tell({ sure: [gone(42, "a")], from: 40, at: 42, to: 42 });
    expect(tell({ ops: [[50, "eve", ["rows", ["a"], true], 1], put(39, "a")], from: 42, at: 42, to: 42 })).toEqual(["a"]);
    tell({ hi: 1, ops: [], from: 0, at: 0, to: 40 });
    expect(said.at(-1).ops).toEqual([[50, "eve", ["rows", ["a"], true], 1], put(39, "a")]);
    expect(s.rows).toEqual([row("a")]);
  });

  it("another tab brings a row back: what was deleted in it before is nothing to wait for", () => {
    const { s, tell } = tab();
    // The row got a key, and then the key went away
    tell({ sure: [[41, "ann", ["rows", ["a"], "c"], "x"], [42, "ann", ["rows", ["a"], "c", true], 0], gone(43, "a")], from: 40, at: 43, to: 43 });
    expect(tell({ sure: [], ops: [[44, "eva", ["rows", ["a"], true], 1]], from: 43, at: 43, to: 43 })).toEqual(["a"]);
    expect("c" in s.rows[0]).toBe(false);
    expect([...record(s).wait].map((op) => op[2].slice(2))).toEqual([[true], [], ["c", true]]);
  });

  it("the server had what this tab waits for, and this tab knows all since then: so it is gone, and the server has to say that", () => {
    const { s, said, tell } = tab();
    s.rows.push(row("b"));
    flush();
    const [b] = said.at(-1).ops;
    tell({ sure: [b], from: 30, at: 32, to: 32 });
    tell({ hi: 1, ops: [], from: 0, at: 0, to: 40 });
    expect(said.at(-1).ops).toEqual([b]);
  });

  it("the server starts again, with lower numbers: what counted before says nothing about these", () => {
    const { s, said, tell } = tab();
    expect(tell({ of: "srv2", all: 1, sure: [[0, "srv2", [], { rows: [] }], put(20, "b")], ops: [], from: 0, at: 25, to: 25 })).toEqual(["b"]);
    s.rows.push(row("own"));
    flush();
    expect(said.at(-1)).toMatchObject({ of: "srv2", at: 25, to: 25 });
  });

  it("the server gave a deletion another number, since a clock was wrong. The old number does not count any more", () => {
    const { tell } = tab();
    tell({ done: [["bob", 90]], from: 40, at: 40, to: 40 });
    expect(tell({ ops: [gone(90, "a")], from: 0, at: 0, to: 40 })).toEqual(["a"]);
  });

  it("the other tab knows more than this one, and has forgotten some deletions: all that it says is all there is", () => {
    const { s, said, tell } = tab(), all = [[0, "srv", [], { rows: [] }], put(50, "b")];
    s.rows.push(row("own")); // the server does not have this one yet
    flush();
    expect(tell({ all: 1, sure: all, ops: [], from: 60, at: 70, to: 70 })).toEqual(["b", "own"]);
    // And this one says from now on that it does not know all deletions up to there
    tell({ hi: 1, from: 0, at: 0, to: 0 });
    expect(said.at(-1)).toMatchObject({ all: 1, from: 60, at: 70 });
  });

  it("the other tab has forgotten some deletions, but this one knew all up to there: both know something", () => {
    const { tell } = tab(), all = [[0, "srv", [], { rows: [] }], put(41, "b")];
    expect(tell({ all: 1, sure: all, ops: [], from: 40, at: 42, to: 42 })).toEqual(["a", "b"]);
  });

  it("the other tab has forgotten some deletions, and this one has heard of something later: then the server has to say what counts", () => {
    const { said, s, tell } = tab();
    expect(tell({ sure: [put(80, "late")], from: 79, at: 80, to: 80 })).toEqual(["a", "late"]);
    expect(tell({ all: 1, sure: [[0, "srv", [], { rows: [] }], put(50, "b")], ops: [], from: 60, at: 70, to: 70 })).toEqual(["a", "b", "late"]);
    s.rows.length = 0;
    flush();
    expect(said.at(-1).at).toBe(40); // so it asks for all since then
  });

  it("the server starts anew and has forgotten that something is gone: what another tab said late does not bring it back", () => {
    const { s, tell } = tab(), note: any = [41, "ann", ["note"], "old"], more: any = [43, "ann", ["more"], "new"];
    tell({ sure: [[42, "ann", ["note", true], 0]], from: 40, at: 42, to: 42 }); // what was in there is not told any more
    // This tab did not know yet that the server has the note. And of the other one the server has never heard
    tell({ ops: [note, more], from: 40, at: 40, to: 40 });
    expect(s).toMatchObject({ more: "new" });
    expect(s).not.toHaveProperty("note");
    tell({ of: "srw", all: 1, sure: [[0, "srw", [], { rows: [] }], put(39, "a")], from: 50, at: 50, to: 50 });
    expect(s).toMatchObject({ more: "new" });
    expect(s).not.toHaveProperty("note");
  });
});

describe("the server", () => {
  /** What the server answers to these changes. */
  const board = () => {
    const s: any = store({ rows: [] }), answers: any[] = [];
    let hear: any;
    later(serve(s, { readyState: 1, send: (text: string) => void answers.push(JSON.parse(text)), addEventListener: (type: string, fn: any) => type === "message" && (hear = fn) } as any));
    const ask = (...ops: any[]) => (hear({ data: JSON.stringify({ ops }) }), flush(), answers.at(-1).ops as any[]);
    return { s, ask };
  };
  const now = Date.now();

  it("says that it is gone, to whoever says something about it", () => {
    const { s, ask } = board(), old = put(now - 99, "a"), end = gone(now - 50, "a");
    ask(old);
    ask(end);
    expect(s.rows).toEqual([]);
    // It is with the server already, it is a change in there that is new, and one from a clock that is wrong
    for (const op of [old, [now - 98, "ann", ["rows", ["a"], "t"], "new"], [now + 9e6, "ann", ["rows", ["a"], "t"], "from tomorrow"]]) expect(ask(op)).toContainEqual(end);
    expect(s.rows).toEqual([]);
  });

  it("does not say it when it is there again", () => {
    const { s, ask } = board(), old = put(now - 99, "a");
    ask(old);
    ask(gone(now - 50, "a"));
    ask([now - 40, "bob", ["rows", ["a"], true], 1]);
    expect(s.rows).toEqual([row("a")]);
    expect(ask(old)).toEqual([]);
  });

  it("says in one message that it is there again and what is in it: a page can be closed between two", () => {
    const { s, ask } = board(), old = put(now - 99, "a"), text = [now - 90, "tim", ["rows", ["a"], "t"], "from Tim"], end = gone(now - 50, "a"), again = [now - 40, "bob", ["rows", ["a"], true], 1];
    const page = () => {
      const said: any[] = [];
      let hear: any;
      later(serve(s, { readyState: 1, send: (text: string) => void said.push(JSON.parse(text)), addEventListener: (type: string, fn: any) => type === "message" && (hear = fn) } as any));
      const tell = (m: object) => (hear({ data: JSON.stringify(m) }), flush());
      tell({ hi: "", at: 0 });
      return { said, tell };
    };
    const bob = page(), ann = page();
    ask(old);
    ask(text);
    ask(end);
    bob.said.length = ann.said.length = 0;
    bob.tell({ ops: [again] });
    // Ann does not know what is in there any more
    expect(ann.said.map((m) => m.ops)).toEqual([[again, old, text]]);
    // Bob said it, and does not know either what Tim wrote
    expect(bob.said.map((m) => m.ops)).toEqual([[old, text]]); // with the answer, not before it: see fourth-live.test.ts
    // Each says from now on that it knows all up to here
    expect(new Set([...ann.said, ...bob.said].map((m) => m.at)).size).toBe(1);
  });
});

it("a tab slept while 2,100 rows went, and then tells the others all that it knows", () => {
  const board: any = store({ rows: [], text: "" }), d = device();
  /** A tab with a connection that delivers at once. It hears nothing while it sleeps. */
  const tab = () => {
    const page: any = {}, server: any = {}, t = { ...open(d, { rows: [] as any[], text: "" }), sleeps: false, back: () => (page.close({}), window.dispatchEvent(new Event("online")), page.open({}), flush()) };
    const end = (own: any, send: (e: object) => void) => ({ send: (data: string) => send({ data }), close() {}, addEventListener: (type: string, fn: any) => (own[type] = fn) });
    later(sync(t.s, () => {
      serve(board, { ...end(server, (e) => t.sleeps || page.message(e)), readyState: 1 } as any);
      return { ...end(page, (e) => server.message(e)), readyState: 0 } as any;
    }));
    page.open({});
    return t;
  };
  const awake = tab(), asleep = tab();
  for (let i = 0; i < 2100; i++) awake.s.rows.push(row("r" + i));
  flush();
  d.hear();
  expect(asleep.s.rows.length).toBe(2100);
  asleep.sleeps = true;
  awake.s.rows.length = 0;
  flush();
  awake.s.rows.push(row("after"));
  flush();
  // It wakes up, and somebody types there before it hears of anything. After so many changes it writes down all that it knows
  for (let i = 0; i < 99; i++) {
    asleep.s.text += ".";
    flush();
  }
  expect(d.text().split('"r7"').length).toBeGreaterThan(1);
  awake.hear();
  expect(awake.s).toMatchObject({ rows: [row("after")], text: ".".repeat(99) });
  asleep.news.length = 0; // it misses what happened
  const late = tab(); // says hello, and what it knows
  asleep.hear();
  expect([awake, asleep, late].map((t) => t.s.rows)).toEqual([[row("after")], [row("after")], [row("after")]]);
  asleep.sleeps = false;
  asleep.back();
  d.hear();
  const all = { board, awake: awake.s, late: late.s, asleep: asleep.s, next: open(d, { rows: [] as any[], text: "" }).s };
  expect(Object.entries(all).map(([name, { rows }]) => [name, rows.length])).toEqual(Object.keys(all).map((name) => [name, 1]));
});

it("undo of what the server refused leaves nothing behind, if what it was in is not there any more", () => {
  const board: any = store({ boxes: [{ id: "here", rows: [] as any[] }] }), mine = history(board), said: any[] = [];
  let hear: any;
  const link: any = { send: (text: string) => said.push(JSON.parse(text)), close() {}, readyState: 1, addEventListener: (type: string, fn: any) => type === "message" && (hear = fn) };
  const stop = sync(board, () => link), tell = (m: object) => (hear({ data: JSON.stringify({ ok: 1, ops: [], at: 40, now: Date.now(), ...m }) }), flush());
  later(stop);
  board.boxes[0].rows.push(row("a"));
  flush();
  board.boxes[0].rows.pop();
  flush();
  // The server has other boxes, so it does not know where this row belongs
  tell({ hi: 1, ops: [[0, "srv", [], { boxes: [{ id: "there", rows: [] }] }]] });
  expect(said.at(-1).ops.map((op: any) => op[2])).toEqual([["boxes", ["here"], "rows", ["a"]], ["boxes", ["here"], "rows", ["a"], true]]);
  tell({ no: [0, 1] });
  mine.undo();
  flush();
  expect(board).toMatchObject({ boxes: [{ id: "there", rows: [] }] });
  expect(all(record(board).root).map((op) => op[2])).toEqual([[]]);
});
