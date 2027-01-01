import { afterEach, describe, expect, it, vi } from "vitest";
import { flush, json, onUpdate, store } from "../../index";
import { history } from "../../history";
import { persist, sync } from "../../live";
import { serve } from "../../live/serve";
import { closeAll, device, later, open } from "../helpers/device";
afterEach(() => { closeAll(); vi.restoreAllMocks(); vi.useRealTimers(); });

/** The two ends of a connection. What is sent is there at once. said: what the page was told. */
const line = () => {
  const end = (): any => ({ readyState: 1, on: {} as any, addEventListener(type: string, f: any) { this.on[type] = f; }, removeEventListener() {}, close() {} });
  const page = end(), server = end(), said: any[] = [];
  page.send = (data: string) => server.on.message?.({ data });
  server.send = (data: string) => { said.push(JSON.parse(data)); page.on.message?.({ data }); };
  return { page, server, said };
};

describe("a clock that was wrong for some time", () => {
  it.each([
    ["the device is an hour ahead after it has connected", 1, 0, 1],
    ["the same, and then its clock is put right", 1, 0, 0],
    ["the clock of the server is set back by an hour", 0, -1, 0],
  ])("%s: what is changed after the next connection still counts", (_, ahead, back, then) => {
    vi.useFakeTimers({ now: 1.8e12 });
    const hour = 36e5, off = { page: 0, server: 0 };
    let who: "page" | "server" = "page";
    const now = Date.now.bind(Date);
    vi.spyOn(Date, "now").mockImplementation(() => now() + off[who]);
    const as = <T>(w: typeof who, fn: () => T): T => { const was = who; who = w; try { return fn(); } finally { who = was; } };
    const board: any = store({ note: "" }), page: any = store({ note: "" });
    let here: any;
    const connect = () => {
      const l = line(), { send } = l.page, answer = l.server.send;
      l.page.send = (data: string) => as("server", () => send(data));
      l.server.send = (data: string) => as("page", () => answer(data));
      as("server", () => serve(board, l.server));
      return (here = l.page);
    };
    later(sync(page, connect));
    off.page = ahead * hour;
    off.server = back * hour;
    vi.advanceTimersByTime(1000);
    page.note = "one"; flush();
    off.page = then * hour;
    here.on.close(); // a new connection: now the page knows the time of the server again
    vi.advanceTimersByTime(60_000);
    page.note = "two"; flush();
    expect([board.note, page.note]).toEqual(["two", "two"]); // was: "one" for the next hour. The server took the change for an old one, and took it back on the page
  });
});

describe("a tab that deletes a row without a connection, and a second tab that meets the server after its new start", () => {
  const row = [5, "x", ["rows", ["a"]], { id: "a", text: "A" }, 0];
  const start = (name: string, at: number) => ({ all: 1, sure: [[0, name, [], { rows: [] }], row], of: name, from: 0, at, to: at });
  const tab = () => {
    const s: any = store({ rows: [] }), h = history(s), out: string[] = [];
    let hear: any;
    later(persist(s, { postMessage: (t: string) => void out.push(t), addEventListener: (_: string, f: any) => void (hear = f) } as any));
    return { s, h, out, tell: (m: any) => { hear({ data: typeof m === "string" ? m : JSON.stringify(m) }); flush(); } };
  };
  const world = () => {
    const one = tab(), two = tab();
    one.tell(start("srv1", 9)); two.tell(start("srv1", 9));
    one.s.rows.pop(); flush();
    two.tell(one.out.at(-1));
    two.tell(start("srv2", 20));
    two.tell({ hi: 1 });
    return { one, two, said: JSON.parse(two.out.at(-1)!) };
  };
  it("the second one still says what is in the row: the server can refuse that it is deleted", () => {
    const { said } = world();
    expect(said.ops.map((op: any) => op[2])).toEqual([["rows", ["a"], true]]);
    expect(said.sure).toContainEqual(row); // was not there, and yet it said that this is all up to 20. So the first tab never got the row back
  });
  it("the first one can take it back at once", () => {
    const { one, two } = world();
    one.tell(two.out.at(-1));
    one.h.undo(); flush();
    expect(json(one.s).rows).toEqual([{ id: "a", text: "A" }]); // was: [], until the next answer of the server
  });
});

it("a page hears what became of its own change before it hears what follows from that", () => {
  const board: any = store({ rows: [], count: 0 }), page: any = store({ rows: [], count: 0 }), l = line();
  onUpdate(board, () => void (board.count = board.rows.length));
  serve(board, l.server);
  later(sync(page, () => l.page));
  l.said.length = 0;
  page.rows.push({ id: "a" }); flush();
  expect(l.said.map((m) => m.ok)).toEqual([1]); // was: first { ops: count }, with a number that says that the page knows all, also what became of the row
  expect([page.count, board.count]).toEqual([1, 1]);
});

it("a row that is put in again, with a list where an object was, and then a change in that list, all in one message: the server does not end", () => {
  const board: any = store({ rows: [] }), l = line(), now = Date.now() + 9;
  serve(board, l.server);
  l.page.send('{"hi":1}');
  board.rows.push({ id: 1, tags: { red: true } }); flush();
  // A page did this without a connection. Was: TypeError: o.filter is not a function, each time it came back
  l.page.send(JSON.stringify({ ops: [[now, "ann", ["rows", [1]], { id: 1, tags: ["red"] }, 0], [now + 1, "ann", ["rows", [1], "tags", ["blue"]], "blue", 1]] }));
  expect(json(board).rows).toEqual([{ id: 1, tags: ["red", "blue"] }]);
});

it("two tabs, and the device has no place for what they have: they do not answer each other without end", () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const d = device(), a = open(d, { note: "" } as any);
  a.s.note = "short"; flush();
  d.limit = d.size() + 50;
  a.s.note = "a long text that has no place".repeat(9); flush();
  const b = open(d, { note: "" } as any);
  b.s.note = "another one that has no place".repeat(9); flush();
  let rounds = 0;
  for (; rounds < 30 && (a.news.length || b.news.length); rounds++) { a.hear(); b.hear(); }
  expect(rounds).toBeLessThan(10);
  expect([a.stop.open, b.stop.open]).toEqual([false, false]);
});

it("in a short list where rows come and go all day, one change takes no longer in the evening", () => {
  const board: any = store({ queue: [] }), l = line();
  serve(board, l.server);
  l.page.send('{"hi":1}');
  let n = Date.now() - 1e8, i = 0;
  const go = (count: number) => {
    const t = performance.now();
    for (const end = i + count; i < end; i++) l.page.send(JSON.stringify({ ops: [[n++, "p", ["queue", ["q" + i]], { id: "q" + i }, i], [n++, "p", ["queue", ["q" + (i - 3)], true], 0]] }));
    return performance.now() - t;
  };
  go(500);
  const morning = go(500);
  go(7000);
  expect(go(500)).toBeLessThan(morning * 6 + 20); // was: 15 times as long, and more with each row
  expect(board.queue.length).toBe(3);
});

it("who may only look does not get what was deleted before", () => {
  const board: any = store({ rows: [] }), a = line(), b = line(), now = Date.now();
  serve(board, a.server);
  a.page.send('{"hi":1}');
  a.page.send(JSON.stringify({ ops: [[now - 9, "ann", ["rows", ["x"]], { id: "x", text: "a secret" }, 0], [now - 8, "ann", ["rows", ["x"], true], 0]] }));
  serve(board, b.server, { canWrite: () => false });
  b.page.send('{"hi":1}');
  for (const op of [[now, "eve", ["rows", ["x"]], { id: "x" }, 0], [now, "eve", ["rows", ["x"], "text"], ""], [now, "eve", ["rows", ["x"], true], 1], [now, "eve", ["rows"], []]]) b.page.send(JSON.stringify({ ops: [op] }));
  expect(b.said).toHaveLength(5);
  expect(JSON.stringify(b.said)).not.toContain("secret");
});

describe("what a page may send", () => {
  const talk = (board: any, options?: any) => {
    const { page, said } = ((l) => (serve(board, l.server, options), l))(line());
    return (m: any) => (page.send(JSON.stringify(m)), said.at(-1));
  };
  it("a change of now is taken, also when its page has sent one from the future", () => {
    const board: any = store({ title: "", mine: {} }), a = talk(board), b = talk(board);
    a({ hi: 1, at: 0 });
    b({ hi: 1, at: 0 });
    b({ ops: [[9e14, "ann", ["mine", "x"], 1]] });
    expect(a({ ops: [[Date.now(), "ann", ["title"], "hello"]] }).no).toBe(undefined);
    expect(board.title).toBe("hello");
    const late: any = [Date.now() + 9e9, "bob", ["title"], "once"];
    a({ ops: [late] });
    a({ ops: [[Date.now() + 1, "ann", ["title"], "later"]] });
    b({ ops: [late] }); // another tab brings it again
    expect(board.title).toBe("later");
  });
  it("whether something is there is asked once for each place", () => {
    const board: any = store({ tasks: [{ id: "a", tags: ["x"] }] }), asked: any[] = [], say = talk(board, { canWrite: (path: any, value: any) => (asked.push([path.join("."), JSON.stringify(value)]), false) });
    say({ hi: 1, at: 0 });
    const n = Date.now();
    say({ ops: Array.from({ length: 50 }, (_, i) => [n + i, "ann", ["tasks", true], 1]) });
    expect(asked).toEqual([["tasks", '[{"id":"a","tags":["x"]}]']]);
    say({ ops: [[n, "ann", ["tasks", true], 1], [n, "ann", ["tasks", ["a"], true], 1]] });
    expect(asked.length).toBe(3);
  });
});
