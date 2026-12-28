import { beforeEach, describe, expect, it } from "vitest";
import { computed, json, store } from "../../index";
import { sync, type Link } from "../../live";
import { saved } from "../../live/saved";

const rows = (n: number) => Array.from({ length: n }, (_, i) => ({ id: i + 1, text: `row ${i + 1}`, done: false }));
const arrive = () => new Promise((done) => setTimeout(done, 10));

/** The two ends of a connection, and all that was sent */
const wire = () => {
  const sent: string[] = [], on = [new Set<any>(), new Set<any>()], open = [new Set<any>(), new Set<any>()];
  const ends = [0, 1].map((i): any => ({
    readyState: 1,
    send(text: string) {
      sent.push(text);
      queueMicrotask(() => ends[1 - i].readyState === 1 && on[1 - i].forEach((hear) => hear({ data: text })));
    },
    addEventListener: (type: string, fn: any) => ({ message: on, open })[type]?.[i].add(fn),
    removeEventListener: (type: string, fn: any) => ({ message: on, open })[type]?.[i].delete(fn),
  }));
  const turn = (state: number) => {
    ends.forEach((end) => (end.readyState = state));
    if (state === 1) open.forEach((all) => all.forEach((fn) => fn({})));
  };
  return { a: ends[0] as Link, b: ends[1] as Link, sent, cut: () => turn(3), again: () => turn(1) };
};
/** A server with this data, and pages that start empty */
const start = async (data: any, pages = 2) => {
  const board: any = store(data), all: { page: any; wire: ReturnType<typeof wire> }[] = [];
  for (let i = 0; i < pages; i++) {
    const it = { page: store({}) as any, wire: wire() };
    all.push(it);
    sync(it.wire.a, board, { source: true, throttleMs: 0 });
    sync(it.wire.b, it.page, { throttleMs: 0 });
  }
  await arrive();
  all.forEach((x) => (x.wire.sent.length = 0));
  return { board, pages: all.map((x) => x.page), wires: all.map((x) => x.wire) };
};

describe("a small sync", () => {
  it("gives a page that starts empty everything, and then what changes", async () => {
    const { board, pages } = await start({ title: "a", tasks: rows(3) });
    expect(json(pages[0])).toEqual({ title: "a", tasks: rows(3) });

    pages[0].tasks[1].done = true;
    pages[0].title = "b";
    await arrive();
    expect(board.tasks[1].done).toBe(true);
    expect(json(pages[1])).toEqual(json(pages[0]));
  });

  it("sends a new first row of 1,000 as one small message", async () => {
    const { pages, wires } = await start({ tasks: rows(1000) });
    pages[0].tasks.unshift({ id: 0, text: "first", done: false });
    await arrive();
    expect(wires[0].sent).toHaveLength(1);
    expect(wires[0].sent[0].length).toBeLessThan(200);
    expect(pages[1].tasks[0].text).toBe("first");
    expect(pages[1].tasks).toHaveLength(1001);
  });

  it("keeps the other rows as the objects that they are", async () => {
    const { pages } = await start({ tasks: rows(3) });
    const [first, second] = pages[1].tasks;
    pages[0].tasks[0].text = "new";
    pages[0].tasks.reverse();
    await arrive();
    expect(pages[1].tasks.map((t: any) => t.id)).toEqual([3, 2, 1]);
    expect(pages[1].tasks[1]).toBe(second);
    expect(pages[1].tasks[2].text).toBe("new");
    expect(first.id).toBe(1);
  });

  it("keeps both changes of one row", async () => {
    const { board, pages } = await start({ tasks: rows(2) });
    pages[0].tasks[0].done = true;
    pages[1].tasks[0].text = "new";
    await arrive();
    for (const s of [board, ...pages]) expect(json(s.tasks[0])).toEqual({ id: 1, text: "new", done: true });
  });

  it("takes the later one of two changes of one value, everywhere", async () => {
    const { board, pages, wires } = await start({ title: "a" });
    wires[0].cut();
    pages[1].title = "earlier";
    await arrive();
    pages[0].title = "later";
    wires[0].again();
    await arrive();
    for (const s of [board, ...pages]) expect(s.title).toBe("later");
  });

  it("moves a row here while it is changed there", async () => {
    const { board, pages } = await start({ tasks: rows(4) });
    pages[0].tasks.unshift(pages[0].tasks.pop());
    pages[1].tasks[3].done = true;
    await arrive();
    for (const s of [board, ...pages]) expect(json(s.tasks).map((t: any) => t.id + (t.done ? " done" : ""))).toEqual(["4 done", "1", "2", "3"]);
  });

  it("keeps a row away that was removed here while it was changed there", async () => {
    const { board, pages } = await start({ tasks: rows(2) });
    pages[0].tasks.shift();
    pages[1].tasks[0].text = "new";
    await arrive();
    for (const s of [board, ...pages]) expect(json(s.tasks)).toEqual(rows(2).slice(1));
  });

  it("brings both sides together after a break", async () => {
    const { board, pages, wires } = await start({ tasks: rows(2), title: "a" });
    wires[0].cut();
    pages[0].tasks.push({ id: 3, text: "offline", done: false });
    pages[1].title = "b";
    pages[1].tasks[0].done = true;
    await arrive();
    expect(board.tasks).toHaveLength(2);
    wires[0].again();
    await arrive();
    for (const s of [board, ...pages]) expect(json(s)).toEqual({ title: "b", tasks: [{ ...rows(1)[0], done: true }, rows(2)[1], { id: 3, text: "offline", done: false }] });
  });

  it("asks before a change goes out or comes in", async () => {
    const board: any = store({ title: "a", secret: "s" }), page: any = store({}), { a, b, sent } = wire();
    sync(a, board, { source: true, throttleMs: 0, check: ([key], _, incoming) => key !== "secret" && !(incoming && key === "title") });
    sync(b, page, { throttleMs: 0 });
    await arrive();
    expect(json(page)).toEqual({ title: "a" });
    page.title = "not allowed";
    page.note = "fine";
    await arrive();
    expect(json(board)).toEqual({ title: "a", secret: "s", note: "fine" });
    expect(sent.join()).not.toContain("secret");
  });

  it("asks for everything inside a new row too, so a password stays where it is", async () => {
    const board: any = store({ users: [{ id: 1, name: "Ann", password: "secret" }], keys: ["a", "b"] }), page: any = store({}), { a, b, sent } = wire();
    const check = (path: any[], value: any) => !path.includes("password") && value !== "b" && value?.id !== 9;
    sync(a, board, { source: true, throttleMs: 0, check });
    sync(b, page, { throttleMs: 0 });
    await arrive();
    expect(json(page)).toEqual({ users: [{ id: 1, name: "Ann" }], keys: ["a", null] });
    board.users.push({ id: 2, name: "Bob", login: { password: "secret", mail: "b@b.b" } }, { id: 9, name: "nobody" });
    board.users[0].password = "secret 2";
    await arrive();
    expect(json(page.users)).toEqual([{ id: 1, name: "Ann" }, { id: 2, name: "Bob", login: { mail: "b@b.b" } }]);
    expect(sent.join()).not.toContain("secret");

    // The same for what comes in
    page.users.push({ id: 3, name: "Cleo", password: "theirs" });
    page.users[0].password = "theirs";
    await arrive();
    expect(json(board.users[0])).toEqual({ id: 1, name: "Ann", password: "secret 2" });
    expect(json(board.users.find((u: any) => u.id === 3))).toEqual({ id: 3, name: "Cleo" });
  });

  it("goes on after messages that make no sense", async () => {
    const errors: any[] = [], board: any = store({ title: "a", tasks: rows(2) }), page: any = store({}), w = wire(), tomorrow = Date.now() + 9e7;
    sync(w.a, board, { source: true, throttleMs: 0, onError: (e) => errors.push(e) });
    sync(w.b, page, { throttleMs: 0 });
    await arrive();
    for (const ops of [5, "x", null, {}, [null], [5], [[]], [[1, 2]], [[tomorrow, "x", ["title"], "far ahead"]], [["1", "x", 5, 1]], [[Date.now(), "x", []]], [[Date.now(), "x", [["tasks"]], 1]], [[Date.now(), "x", ["__proto__", "bad"], 1]], [[NaN, "x", ["title"], 1]]])
      w.b.send!(JSON.stringify({ hi: 1, ops }));
    w.b.send!("no json");
    await arrive();
    expect(errors.length).toBeGreaterThan(5);
    expect(json(board)).toEqual({ title: "a", tasks: rows(2) });
    expect(({} as any).bad).toBeUndefined();

    page.tasks[1].done = true;
    board.title = "b";
    await arrive();
    const late: any = store({}), other = wire(); // and somebody new still gets everything
    sync(other.a, board, { throttleMs: 0 });
    sync(other.b, late, { throttleMs: 0 });
    await arrive();
    for (const s of [board, page, late]) expect(json(s)).toEqual({ title: "b", tasks: [rows(2)[0], { ...rows(2)[1], done: true }] });
  });

  it("leaves computed values alone", async () => {
    const make = (): any => {
      const s: any = store({ tasks: rows(2), open: computed(() => s.tasks.filter((t: any) => !t.done).length) });
      return s;
    };
    const one = make(), two = make(), { a, b, sent } = wire();
    sync(a, one, { source: true, throttleMs: 0 });
    sync(b, two, { throttleMs: 0 });
    one.tasks[0].done = true;
    await arrive();
    expect(two.open).toBe(1);
    expect(sent.join()).not.toContain('"open"');
  });

  it("starts a server again with its file, as if only the connection was broken", async () => {
    const lines: string[] = [], file = (): any => ({ send: (text: string) => void lines.push(text), addEventListener: (type: string, hear: any) => type === "message" && [...lines].forEach((data) => hear({ data })), removeEventListener() {} });
    const boot = (): any => {
      const s = store({ tasks: rows(1) });
      sync(file(), s, { source: true, throttleMs: 0 });
      return s;
    };
    const board = boot(), page: any = store({}), first = wire();
    sync(first.a, board, { throttleMs: 0 });
    const stop = sync(first.b, page, { throttleMs: 0 });
    await arrive();
    page.tasks.push({ id: 2, text: "arrived", done: false });
    await arrive();
    first.cut(); // it falls over
    page.tasks.push({ id: 3, text: "while it was away", done: false });
    stop();
    const again = boot(), second = wire();
    expect(again.tasks.map((t: any) => t.text)).toEqual(["row 1", "arrived"]);
    sync(second.a, again, { throttleMs: 0 });
    sync(second.b, page, { throttleMs: 0 });
    await arrive();
    expect(json(again)).toEqual(json(page));
    expect(again.tasks).toHaveLength(3);
  });

  describe("saved()", () => {
    beforeEach(() => localStorage.clear());

    it("keeps what was changed offline after the tab was closed", async () => {
      const board: any = store({ tasks: rows(1) }), first: any = store({}), one = wire();
      const close = sync(saved("board"), first, { throttleMs: 0 });
      sync(one.a, board, { source: true, throttleMs: 0 });
      const stop = sync(one.b, first, { throttleMs: 0 });
      await arrive();
      one.cut();
      first.tasks.push({ id: 2, text: "offline", done: false });
      stop();
      close();
      board.tasks[0].done = true;

      const second: any = store({}), two = wire();
      sync(saved("board"), second, { throttleMs: 0 });
      expect(second.tasks).toHaveLength(2);
      sync(two.a, board, { source: true, throttleMs: 0 });
      sync(two.b, second, { throttleMs: 0 });
      await arrive();
      for (const s of [board, second]) expect(json(s)).toEqual({ tasks: [{ ...rows(1)[0], done: true }, { id: 2, text: "offline", done: false }] });
    });
  });
});
