// @vitest-environment node
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { get, request } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

const built = existsSync("dist/draft.js") && existsSync("dist/live-server.js"), done: (() => void)[] = [];
afterEach(() => done.splice(0).reverse().forEach((stop) => stop()));

/** The agents of an app with this data, without a server. The command and this use the built jods, so its store comes from there too. */
const start = async (data: any, more: Record<string, any> = {}, kept = { text: undefined as string | undefined, read: () => kept.text, write: (text: string) => void (kept.text = text) }) => {
  const { flush, json, store } = await import(resolve("dist/index.js")), { agents } = await import(resolve("bin/agents.mjs"));
  const rooms: Record<string, any> = Object.fromEntries(Object.entries<any>({ "/live": data, ...more }).map(([at, one]) => [at, store(one)]));
  const all = agents({ names: () => Object.keys(rooms), room: (at: string) => rooms[at], code: () => "the code", url: () => "http://localhost:3000", version: "7", kept });
  let id = 0;
  const ask = (method: string, params?: any, path = "") => all.mcp(path, JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params }));
  // lost: the answer does not arrive
  const use = async (name: string, args = {}, path = "", lost = false) => {
    const [, { result }, sent] = await ask("tools/call", { name, arguments: args }, path);
    if (!lost) sent?.();
    flush();
    return (result.isError ? "ERROR " : "") + result.content[0].text;
  };
  const propose = (...changes: any[]) => use("propose", { changes });
  const read = async (args = {}, path = "", lost = false) => JSON.parse(await use("read", args, path, lost));
  const decide = (rows: any[], yes: boolean, said?: string, at = "/live") => (all.decide(at, JSON.parse(JSON.stringify({ rows, yes, said }))), flush());
  return { all, ask, use, propose, read, decide, kept, board: rooms["/live"], rooms, now: () => json(rooms["/live"]), rows: (at = "/live") => json(all.seen(at)).rows, note: () => all.seen("/live").note };
};
const list = () => ({ title: "Party", todos: [{ id: "a", text: "Milk", done: false }, { id: "b", text: "Call Ben", done: false }], tags: ["home"] });

describe.skipIf(!built)("an agent in the app", () => {
  it("proposes, and nothing changes until somebody says yes", async () => {
    const { propose, read, decide, now, rows } = await start(list());
    expect(await read()).toEqual({ data: list(), waiting: [], people: 0 });
    expect(await propose({ op: "set", path: ["todos", "a", "text"], value: "Oat milk" }, { op: "add", path: ["todos"], value: { text: "Cake", done: false } }, { op: "remove", path: ["todos", "b"] })).toContain("3 changes wait");
    expect(now()).toEqual(list());
    expect(rows().map((row: any) => [row.kind, row.name, row.where])).toEqual([["set", "", ["Milk", "text"]], ["remove", "Call Ben", ["todos"]], ["add", "Cake", ["todos"]]]);
    decide(rows().filter((row: any) => row.kind !== "remove"), true);
    expect(now().todos.map((row: any) => row.text)).toEqual(["Oat milk", "Cake", "Call Ben"]);
    decide(rows(), false);
    expect(now().todos.map((row: any) => row.text)).toEqual(["Oat milk", "Cake", "Call Ben"]);
    expect(rows()).toEqual([]);
    expect((await read()).decided.map((one: any) => [one.yes, one.op])).toEqual([[true, "set"], [true, "add"], [false, "remove"]]);
  });

  it("can do each kind of change", async () => {
    const { propose, decide, now, rows } = await start({ ...list(), who: { name: "Pip", age: 7 } });
    await propose(
      { op: "add", path: ["todos"], value: { id: "c", text: "Cake" }, before: "b" },
      { op: "move", path: ["todos", "a"] },
      { op: "set", path: ["who", "name"], value: "Ann" },
      { op: "remove", path: ["who", "age"] },
      { op: "set", path: ["when"], value: "Friday" },
      { op: "add", path: ["tags"], value: "party" },
      { op: "remove", path: ["tags", "home"] },
      { op: "set", path: ["todos", "b"], value: { text: "Write to Ben" } },
    );
    decide(rows(), true);
    expect(now()).toEqual({ title: "Party", when: "Friday", who: { name: "Ann" }, tags: ["party"], todos: [{ id: "c", text: "Cake" }, { id: "b", text: "Write to Ben" }, { id: "a", text: "Milk", done: false }] });
  });

  it("says where each change is, in the words of the people", async () => {
    const { propose, rows } = await start({ days: [{ id: "d1", name: "Saturday", stops: [{ id: "s1", time: "20:00", what: "Dinner", cost: 25 }, { id: "s2", time: "9:00", what: "Museum", cost: 9 }] }], who: { name: "Pip" }, tags: ["a"] });
    await propose(
      { op: "set", path: ["days", "d1", "stops", "s1", "cost"], value: 20 },
      { op: "add", path: ["days", "d1", "stops"], value: { time: "13:00", what: "Lunch", cost: 18 } },
      { op: "move", path: ["days", "d1", "stops", "s1"] },
      { op: "set", path: ["who", "name"], value: "Ann" },
      { op: "add", path: ["tags"], value: "b" },
      { op: "remove", path: ["tags", "a"] },
    );
    expect(rows().map((row: any) => [row.kind, row.where.join(" › "), row.name]).sort()).toEqual([
      ["add", "Saturday › stops", "Lunch"],
      ["add", "tags", "b"],
      ["order", "Saturday › stops", expect.stringMatching(/^Museum, (Lunch, )?Dinner$/)],
      ["remove", "tags", "a"],
      ["set", "Saturday › Dinner › cost", ""],
      ["set", "who › name", ""],
    ]);
  });

  it("tells people why, and the agent what they said", async () => {
    const { propose, read, rows, decide } = await start(list());
    await propose({ op: "remove", path: ["todos", "b"], why: "twice in the list" }, { op: "set", path: ["title"], value: "Ben's party", why: "clearer" }, { op: "add", path: ["tags"], value: "x" });
    const row = (op: string) => rows().find((one: any) => one.kind === op);
    expect([row("remove").why, row("set").why, row("add").why]).toEqual(["twice in the list", "clearer", ""]);
    await propose({ op: "set", path: ["when"], value: "Friday" });
    expect(row("remove").why).toBe("twice in the list");
    // Another value for the same key, and nothing is said about it: the reason of the first one does not stay
    await propose({ op: "set", path: ["title"], value: "Ben's Party" });
    expect(row("set").why).toBe("");
    await propose({ op: "set", path: ["title"], value: "Ben's party", why: "clearer" });
    decide([row("remove")], false, "He has two phones");
    decide([row("add")], true);
    decide([], false, "Please ask Mia too");
    expect(await read()).toMatchObject({
      decided: [{ yes: false, op: "remove", path: ["todos", "b"], was: { text: "Call Ben" }, why: "twice in the list", said: "He has two phones" }, { yes: true, op: "add", path: ["tags"], value: "x" }],
      said: ["Please ask Mia too"],
      waiting: [{ op: "set", path: ["title"], was: "Party", value: "Ben's party", why: "clearer" }, { op: "set", path: ["when"], value: "Friday" }],
    });
    expect(Object.keys(await read())).toEqual(["data", "waiting", "people"]);
  });

  it("says what people changed since the last look, without what they accepted", async () => {
    const { propose, read, rows, decide, board } = await start(list());
    expect(await read()).not.toHaveProperty("changed");
    await propose({ op: "set", path: ["todos", "a", "done"], value: true }, { op: "add", path: ["todos"], value: { id: "c", text: "Cake", done: false } });
    decide(rows(), true);
    board.todos.splice(1, 1);
    board.todos[0].text = "Oat milk";
    expect((await read()).changed).toEqual([{ op: "set", path: ["todos", "a", "text"], was: "Milk", value: "Oat milk" }, { op: "remove", path: ["todos", "b"], was: { id: "b", text: "Call Ben", done: false } }]);
    expect(await read()).not.toHaveProperty("changed");
  });

  it("knows what people did to something that they accepted, and where it went", async () => {
    const { propose, read, rows, decide, board, now } = await start({ list: ["a", "b", "c"].map((id) => ({ id, text: id })) });
    await propose({ op: "add", path: ["list"], value: { id: "n", text: "new" }, before: "a", why: "missing" }, { op: "move", path: ["list"], order: ["c", "b", "a"], why: "c is first" });
    board.list.push({ id: "p", text: "of a person" });
    await Promise.resolve();
    decide(rows(), true);
    board.list.find((row: any) => row.id === "n").text = "newer";
    const { decided, changed, data } = await read();
    expect(data.list.map((row: any) => row.id)).toEqual(["n", "c", "b", "a", "p"]);
    expect(decided).toEqual([
      { yes: true, op: "add", path: ["list"], value: { id: "n", text: "new" }, before: "a", why: "missing" },
      { yes: true, op: "move", path: ["list"], order: ["n", "c", "b", "a"], names: "new, c, b, a", why: "c is first" },
    ]);
    // Two agents were told of a new order here, because a person had put a row at the end
    expect(changed).toEqual([{ op: "set", path: ["list", "n", "text"], was: "new", value: "newer" }, { op: "add", path: ["list"], value: { id: "p", text: "of a person" } }]);
    expect(now()).toEqual(data);
  });

  it("says what is new, and what changes nothing", async () => {
    const { propose, use } = await start({ title: "Party", who: { name: "Pip", age: 7 }, list: ["a", "b", "c"].map((id) => ({ id })) });
    const said = async (...changes: any[]) => (await propose(...changes)).split("\n").slice(0, -1).map((line: string) => line.replace(", but nobody has it open right now (http://localhost:3000)", ""));
    expect(await said({ op: "set", path: ["title"], value: "x" }, { op: "remove", path: ["list", "b"] })).toEqual(["2 changes wait for a yes in the page."]);
    expect(await said({ op: "set", path: ["title"], value: "y" })).toEqual(["2 changes wait for a yes in the page, 1 of them new."]);
    expect(await said({ op: "set", path: ["title"], value: "y" })).toEqual(["2 changes wait for a yes in the page, 0 of them new.", "Change 1 changes nothing, it is like that already."]);
    const nothing = [{ op: "move", path: ["list"], order: ["a", "c"] }, { op: "move", path: ["list", "a"], before: "c" }, { op: "move", path: ["list", "c"] }, { op: "set", path: ["who"], value: { age: 7, name: "Pip" } }, { op: "set", path: ["list", "a"], value: {} }];
    expect(await said(...nothing, { op: "add", path: ["list"], value: {} })).toEqual(["3 changes wait for a yes in the page, 1 of them new.", ...nothing.map((_, i) => `Change ${i + 1} changes nothing, it is like that already.`)]);
    expect(await said({ op: "set", path: ["title"], value: "Party" })).toEqual(["2 changes wait for a yes in the page, 0 of them new."]);
    expect((await use("propose", { changes: [{ op: "move", path: ["list"], order: ["c", "a"] }], instead: true })).split("\n")[1]).toContain('"order":["c","b","a"],"names":"{\\"id\\":\\"c\\"}, ');
  });

  it("waits until people have decided", async () => {
    const { use, propose, rows, decide, board } = await start(list());
    let got: any;
    const wait = async () => ((got = undefined), use("read", { wait: true }).then((text) => (got = JSON.parse(text)))), soon = () => new Promise((later) => setTimeout(later, 5));
    await wait();
    expect(got.waiting).toEqual([]);
    await propose({ op: "set", path: ["title"], value: "x" }, { op: "remove", path: ["todos", "b"] });
    wait();
    decide(rows().slice(0, 1), true);
    await soon();
    expect(got).toBeUndefined();
    decide(rows(), false);
    await soon();
    expect(got.decided.map((one: any) => one.yes)).toEqual([true, false]);
    // Somebody writes something first
    await propose({ op: "set", path: ["title"], value: "y" });
    wait();
    decide([], false, "One moment");
    await soon();
    expect([got.said, got.waiting.length]).toEqual([["One moment"], 1]);
    // Nothing is left to decide, because the row is gone
    await propose({ op: "set", path: ["todos", "a", "text"], value: "z" });
    decide(rows().filter((row: any) => row.path[0] === "title"), false);
    wait();
    board.todos.splice(0, 1);
    await soon();
    expect(got.changed).toMatchObject([{ op: "remove", path: ["todos", "a"] }]);
  });

  it("does not wait for ever", async () => {
    const { use, propose } = await start(list());
    await propose({ op: "set", path: ["title"], value: "x" });
    vi.useFakeTimers();
    done.push(() => vi.useRealTimers());
    const answer = use("read", { wait: true });
    await vi.advanceTimersByTimeAsync(50_000);
    expect(JSON.parse(await answer).waiting).toHaveLength(1);
  });

  it("can take back what waits", async () => {
    const { use, propose, rows, now } = await start(list()), all = () => rows().map((row: any) => row.path.join());
    await propose({ op: "set", path: ["title"], value: "x" }, { op: "remove", path: ["todos", "b"] });
    expect(await use("propose", { instead: true, changes: [{ op: "remove", path: ["todos", "z"] }] })).toContain("Nothing is proposed");
    expect(all()).toEqual(["title", "todos,b"]);
    await use("propose", { instead: true, changes: [{ op: "set", path: ["todos", "b", "done"], value: true }] });
    expect(all()).toEqual(["todos,b,done"]);
    expect(await use("propose", { instead: true, changes: [] })).toBe('Nothing waits for a yes.\n{"waiting":[],"people":0}');
    expect([all(), now()]).toEqual([[], list()]);
  });

  it("says it in the words in which it is asked", async () => {
    const { use, propose, read } = await start({ ...list(), when: "Friday" });
    await propose(
      { op: "add", path: ["todos"], value: { id: "c", text: "Cake" }, before: "a" },
      { op: "set", path: ["todos", "a", "text"], value: "Oat milk", why: "for Mia" },
      { op: "remove", path: ["when"] },
      { op: "remove", path: ["tags", "home"] },
      { op: "move", path: ["todos"], order: ["b", "c", "a"], why: "Ben first" },
    );
    const { waiting } = await read();
    expect(waiting).toHaveLength(5);
    await use("propose", { instead: true, changes: waiting });
    expect((await read()).waiting).toEqual(waiting);
  });

  it("puts rows into another order", async () => {
    const all = (...ids: string[]) => ({ list: ids.map((id) => ({ id })) });
    const order = async (...changes: any[]) => {
      const { propose, rows, decide, now } = await start(all("a", "b", "c", "d")), said = await propose(...changes);
      if (said.startsWith("ERROR")) return said;
      decide(rows(), true);
      return now().list.map((row: any) => row.id).join("");
    };
    const move = (...ids: any[]) => ({ op: "move", path: ["list"], order: ids });
    expect(await order(move("d", "c", "b", "a"))).toBe("dcba");
    // Those that are left out stay where they are
    expect(await order(move("d", "a"))).toBe("dbca");
    expect(await order({ op: "add", path: ["list"], value: { id: "n" }, before: "b" }, move("c", "b", "a"))).toBe("cnbad");
    // Two agents named a row that they took out in the same call
    expect(await order({ op: "remove", path: ["list", "b"] }, move("d", "b", "c", "a"))).toBe("dca");
    expect(await order(move("a", "z"))).toBe('ERROR Nothing is proposed. Change 1: order: there is no row "z". There is: ["a","b","c","d"]');
    expect(await order(move("a", "b", "a"))).toContain("order names a row twice");
    expect(await order({ op: "move", path: ["list"], order: "a" })).toContain("order is a list of ids");
  });

  it("talks with the people", async () => {
    const { use, read, decide, note, propose } = await start(list());
    expect(await use("say", { text: " Is Ben's sister invited? " })).toBe("People see it in the page, but nobody has it open right now (http://localhost:3000).");
    expect(note()).toBe("Is Ben's sister invited?");
    let got: any;
    read({ wait: true }).then((answer) => (got = answer));
    const soon = () => new Promise((later) => setTimeout(later, 5));
    await soon();
    expect(got).toBeUndefined();
    decide([], false, "Yes, she is");
    await soon();
    expect([got.said, note()]).toEqual([["Yes, she is"], ""]);
    // OK without a word: the message is gone, and nobody waits for an answer any more
    await use("say", { text: "All done" });
    decide([], false, "");
    expect(note()).toBe("");
    expect(await use("say", { text: "Bye" })).toBe('People see it in the page, but nobody has it open right now (http://localhost:3000).\n{"said":["OK"]}');
    expect(await read()).not.toHaveProperty("said");
    decide([], false, "");
    decide([], false, ""); // a second page was a moment later
    expect((await read({ wait: true })).said).toEqual(["OK"]);
    // What they say with several decisions is said once
    await propose({ op: "set", path: ["title"], value: "x" }, { op: "remove", path: ["todos", "b"] });
    decide((await start(list())).rows(), false);
    expect(await use("say", { text: " " })).toContain("ERROR text is what people read");
  });

  it("says a word once that was said to several changes", async () => {
    const { propose, read, rows, decide } = await start(list());
    await propose({ op: "set", path: ["title"], value: "x" }, { op: "remove", path: ["todos", "b"] });
    decide(rows(), false, "Not now");
    const { decided, said } = await read();
    expect([decided.map((one: any) => [one.yes, one.op, one.said]), said]).toEqual([[[false, "set", undefined], [false, "remove", undefined]], ["Not now"]]);
  });

  it("says it again, if the answer did not arrive", async () => {
    const { propose, read, rows, decide, board, ask } = await start(list());
    await propose({ op: "set", path: ["title"], value: "x" });
    decide(rows(), true);
    decide([], false, "Thanks");
    board.todos[0].text = "Oat milk";
    const first = await read({}, "", true);
    expect(first).toMatchObject({ decided: [{ yes: true, value: "x" }], said: ["Thanks"], changed: [{ path: ["todos", "a", "text"], value: "Oat milk" }] });
    expect(await read()).toEqual(first);
    expect(Object.keys(await read())).toEqual(["data", "waiting", "people"]);
    // What happens while an answer is on its way is not in it, and comes with the next one
    await propose({ op: "set", path: ["title"], value: "y" });
    const [, , sent] = await ask("tools/call", { name: "read" });
    decide(rows(), false, "No");
    decide([], false, "Thanks");
    board.todos[0].text = "Rum";
    await Promise.resolve();
    sent();
    expect(await read()).toMatchObject({ decided: [{ yes: false, value: "y", said: "No" }], said: ["Thanks"], changed: [{ value: "Rum" }] });
  });

  it("keeps what waits, and what the agent has not heard, over a new start of the server", async () => {
    const data = { ...list(), when: "Friday", where: "Home", nested: { deep: { a: 1 } } }, first = await start(data);
    await first.propose(
      { op: "add", path: ["todos"], value: { id: "c", text: "Cake" }, before: "b", why: "missing" },
      { op: "add", path: ["todos"], value: { id: "d", text: "Drinks" }, before: "b" },
      { op: "add", path: ["todos"], value: { id: "e", text: "Last" } },
      { op: "add", path: ["tags"], value: "fun" },
      { op: "set", path: ["todos", "a", "text"], value: "Oat milk", why: "for Mia" },
      { op: "set", path: ["when"], value: "Saturday" },
      { op: "set", path: ["where"], value: "Park" },
      { op: "set", path: ["nested", "deep"], value: { b: 2 } },
      { op: "set", path: ["new"], value: null },
      { op: "remove", path: ["tags", "home"] },
      { op: "remove", path: ["title"] },
    );
    await first.use("say", { text: "What do you think?" });
    const row = first.rows().find((one: any) => one.path[0] === "title");
    first.decide([row], false, "We need a title");
    const { waiting } = await first.read({}, "", true);
    // { b: 2 } instead of { a: 1 } are two changes
    expect(waiting).toHaveLength(11);
    // In the meantime the server was off, and somebody had written something else there
    const again = await start({ ...first.now(), where: "Beach" }, {}, first.kept), { all, rows } = again;
    all.page({ addEventListener() {}, send() {}, readyState: 1 }, "/live");
    expect(rows()).toEqual(first.rows().filter((one: any) => one.path[0] !== "where"));
    const news = await again.read();
    expect(news).toMatchObject({ people: 1, decided: [{ yes: false, op: "remove", path: ["title"], said: "We need a title" }] });
    expect(news.waiting).toEqual(waiting.filter((one: any) => one.path[0] !== "where"));
    expect(news.changed).toEqual([{ op: "set", path: ["where"], was: "Home", value: "Beach" }]);
    expect(again.note()).toBe("What do you think?");
    again.decide(rows(), true);
    expect(again.now()).toEqual({ ...data, todos: [{ id: "a", text: "Oat milk", done: false }, { id: "c", text: "Cake" }, { id: "d", text: "Drinks" }, { id: "b", text: "Call Ben", done: false }, { id: "e", text: "Last" }], tags: ["fun"], when: "Saturday", where: "Beach", nested: { deep: { b: 2 } }, new: null });
    again.decide([], false, "It was nice");
    again.decide([], false, "Bye");
    const last = await start(again.now(), {}, first.kept);
    expect([last.note(), (await last.read()).said]).toEqual(["", ["It was nice", "Bye"]]);
    // What it has heard is not said again after the next start
    expect(await (await start(again.now(), {}, first.kept)).read()).not.toHaveProperty("said");
    // Something that is no JSON does not stop anybody
    first.kept.text = "{";
    expect((await (await start(list(), {}, first.kept)).read()).waiting).toEqual([]);
  });

  it("knows how many people are there", async () => {
    const { all, read, propose } = await start(list()), on: Record<string, any[]> = {};
    expect(await propose({ op: "set", path: ["title"], value: "x" })).toContain("1 change waits for a yes in the page, but nobody has it open right now (http://localhost:3000).\n{");
    const page = (at: string) => all.page({ addEventListener: (type: string, fn: any) => (on[at + type] ??= []).push(fn), send() {}, readyState: 1 }, at);
    page("/live");
    page("/another");
    expect((await read()).people).toBe(1);
    expect(await propose({ op: "set", path: ["title"], value: "y" })).not.toContain("nobody");
    on["/liveclose"].forEach((fn) => fn());
    expect((await read()).people).toBe(0);
  });

  it("proposes all or nothing, and says what is wrong", async () => {
    const { propose, rows, read } = await start(list()), fine = { op: "set", path: ["title"], value: "x" };
    expect(await propose(fine, { op: "set", path: ["todos", "z", "text"], value: "x" })).toBe('ERROR Nothing is proposed. Change 2: There is nothing at ["todos","z"]. There is: ["a","b"]');
    expect(await propose(fine, { op: "add", path: ["title"], value: "x" })).toContain('Change 2: ["title"] is not a list');
    expect(await propose({ op: "add", path: ["todos"], value: { id: "a", text: "again" } })).toContain('There is a row "a" already');
    expect(await propose({ op: "add", path: ["todos"], value: { text: "x" }, before: "z" })).toContain('before: there is no row "z"');
    expect(await propose({ op: "remove", path: ["nothing"] })).toContain('There is nothing at ["nothing"]. There is: ["title","todos","tags"]');
    expect(await propose({ op: "set", path: ["title"] })).toContain("set needs a value");
    expect(await propose({ op: "rename", path: ["title"], value: "x" })).toContain("op is one of set, add, remove, move");
    expect(await propose({ op: "set", path: [], value: {} })).toContain("path is a list of keys that is not empty");
    expect(await propose({ op: "set", path: ["title", "x"], value: 1 })).toContain('["title"] is a value and has no keys');
    expect(await propose()).toContain("ERROR changes is a list that is not empty");
    expect(await propose({ op: "set", path: ["__proto__", "x"], value: 1 })).toContain("ERROR A key with this name is not possible");
    expect([rows(), (await read()).waiting]).toEqual([[], []]);
    expect(({} as any).x).toBeUndefined();
  });

  it("leaves alone what people did in the meantime", async () => {
    const { propose, board, now, rows, decide } = await start(list());
    await propose({ op: "set", path: ["todos", "b", "done"], value: true });
    board.todos.unshift({ id: "n", text: "First", done: false });
    board.todos[2].text = "Call Bea";
    await Promise.resolve();
    decide(rows(), true);
    expect(now().todos).toEqual([{ id: "n", text: "First", done: false }, { id: "a", text: "Milk", done: false }, { id: "b", text: "Call Bea", done: true }]);
  });

  it("a yes counts only for what that person saw", async () => {
    const { propose, board, now, rows, decide } = await start(list());
    await propose({ op: "set", path: ["todos", "a", "text"], value: "Oat milk" });
    const seen = rows();
    await propose({ op: "set", path: ["todos", "a", "text"], value: "Rum" });
    decide(seen, true);
    expect(now().todos[0].text).toBe("Milk");
    const later = rows();
    board.todos[0].text = "Butter"; // somebody writes there while the other one reads
    await Promise.resolve();
    decide(later, true);
    expect(now().todos[0].text).toBe("Butter");
    expect(rows().map((row: any) => [row.was, row.is])).toEqual([["Butter", "Rum"]]);
    decide(rows(), true);
    expect(now().todos[0].text).toBe("Rum");
    decide(seen, true, "", "/other"); // nothing there
  });

  it("has the data of one address, and nobody at another one sees what waits there", async () => {
    const { use, read, rows, decide, rooms } = await start(list(), { "/trip/vienna": { stops: [] } });
    expect(await use("read")).toContain("ERROR The app has data at more than one address. Somebody has to say which one, in the address of this server: http://localhost:3000/mcp/trip/vienna");
    expect((await read({}, "/trip/vienna")).data).toEqual({ stops: [] });
    await use("propose", { changes: [{ op: "add", path: ["stops"], value: { title: "Opera" } }] }, "/trip/vienna");
    expect(rows()).toEqual([]);
    expect(rows("/trip/vienna")).toMatchObject([{ name: "Opera", is: { id: expect.stringMatching(/^[\da-f-]{36}$/), title: "Opera" } }]);
    decide(rows("/trip/vienna"), true);
    expect(rooms["/trip/vienna"].stops).toHaveLength(0);
    decide(rows("/trip/vienna"), true, "", "/trip/vienna");
    expect(rooms["/trip/vienna"].stops).toHaveLength(1);
    expect(await use("read", {}, "/trip/rome")).toBe("ERROR The app has no data at /trip/rome yet. Open http://localhost:3000/trip/rome in a browser, then try again");
  });

  it("by chance: all accepted is what plain JavaScript does, and nothing else ever changes the data", async () => {
    let seed = Number(process.env.SEED ?? 1);
    const chance = (n: number) => ((seed = (seed * 48271) % 2147483647) >>> 4) % n, some = (all: any[]) => all[chance(all.length)];
    const copy = (data: any) => JSON.parse(JSON.stringify(data)), counts = { proposed: 0, refused: 0, late: 0 };
    for (let program = 0; program < 150; program++) {
      let n = 0;
      const row = (): any => ({ id: `r${program}-${++n}`, text: some(["Milk", "Bread", "Cake", ""]), done: !chance(2), ...(chance(3) ? {} : { parts: [{ id: `p${++n}`, name: "x" }] }) });
      const { propose, read, board, now, rows, decide } = await start({ title: "t", todos: [row(), row(), row()].slice(chance(3)), who: { name: "Pip" } });
      // What one change is for the agent, and what a person would write for it. undefined: it is not possible
      const change = (data: any): [any, () => void] | undefined => {
        const list = data.todos, one = some(list), at = one && list.indexOf(one), into = !chance(3) && one?.parts ? { path: ["todos", one.id, "parts"], list: one.parts } : { path: ["todos"], list };
        const before = !chance(2) && into.list.length ? some(into.list) : undefined, value: any = into.list === list ? row() : { id: `p${++n}`, name: "y" };
        const put = (what: any) => into.list.splice(before ? into.list.indexOf(before) : into.list.length, 0, what), found = some(into.list);
        return some([
          () => [{ op: "set", path: ["title"], value: "T" + ++n }, () => void (data.title = "T" + n)],
          () => [{ op: "set", path: ["who", some(["name", "age"])], value: ++n }, function (this: any) { data.who[this.path[1]] = this.value; }],
          () => data.who.age !== undefined && [{ op: "remove", path: ["who", "age"] }, () => delete data.who.age],
          () => one && [{ op: "set", path: ["todos", one.id, "text"], value: "x" + ++n }, function (this: any) { one.text = this.value; }],
          () => one && [{ op: "set", path: ["todos", one.id], value: { text: "all new" } }, () => void (list[at] = { id: one.id, text: "all new" })],
          () => [{ op: "add", path: into.path, value, ...(before && { before: before.id }) }, () => put(value)],
          () => found && [{ op: "remove", path: [...into.path, found.id] }, () => into.list.splice(into.list.indexOf(found), 1)],
          () => found && before !== found && [{ op: "move", path: [...into.path, found.id], ...(before && { before: before.id }) }, () => put(into.list.splice(into.list.indexOf(found), 1)[0])],
        ])() || undefined;
      };
      // What the agent heard, one after the other, has to give the data: nothing is missing, nothing is too much
      let mine: any, byHand = false;
      const hears = ({ data, decided = [], changed = [] }: any) => {
        if (mine && !byHand) expect(changed).toEqual([]);
        byHand = false;
        for (const { yes = true, op, path, value, before, order } of mine ? [...decided, ...changed] : []) {
          if (!yes) continue;
          const at = (steps: any[]) => steps.reduce((part, step) => (Array.isArray(part) ? part.find((row) => row.id === step) : part[step]), mine), key = path.at(-1), above = at(path.slice(0, -1));
          if (op === "move") {
            const rows = at(path), places = order.map((id: any) => rows.findIndex((row: any) => row.id === id)), moved = places.map((place: number) => rows[place]);
            places.sort((a: number, b: number) => a - b).forEach((place: number, i: number) => (rows[place] = moved[i]));
          } else if (op === "add") at(path).splice(before === undefined ? at(path).length : at(path).findIndex((row: any) => row.id === before), 0, copy(value));
          else if (op === "set") above[key] = copy(value);
          else if (Array.isArray(above)) above.splice(above.findIndex((row) => row.id === key), 1);
          else delete above[key];
        }
        if (mine && data) expect(mine).toEqual(data);
        if (data) mine = copy(data);
      };
      if (chance(4)) hears(await read());
      for (let round = 0; round < 3; round++) {
        const was = now(), wanted = copy(was), asked: any[] = [];
        for (let k = 1 + chance(4); k--; ) {
          const one = change(wanted);
          if (!one) continue;
          asked.push(copy(one[0]));
          one[1].call(one[0]);
        }
        if (!asked.length) continue;
        const wrong = !chance(5) && asked.splice(chance(asked.length + 1), 0, some([{ op: "remove", path: ["nobody"] }, { op: "set", path: ["todos", "nobody", "text"], value: 1 }]));
        const said = await propose(...asked);
        if (!said.startsWith("ERROR")) hears(JSON.parse(said.split("\n").at(-1)!));
        expect(now()).toEqual(was);
        if (wrong) {
          counts.refused++;
          expect(said).toContain("Nothing is proposed");
          continue;
        }
        counts.proposed++;
        const seen = rows();
        if (!chance(3)) {
          decide(seen, false);
          expect([now(), rows()]).toEqual([was, []]);
        } else if (!chance(3)) {
          // Somebody writes in the meantime, and it stays unless they said yes to something else in this place
          counts.late++;
          byHand = true;
          const title = (board.title = "mine" + ++n);
          board.todos.push({ id: `m${++n}`, text: "mine", done: false });
          await Promise.resolve();
          decide(seen, true);
          expect(now().todos.map((task: any) => task.id)).toContain(`m${n}`);
          expect(now().title).toBe(title);
          decide(rows(), false);
        } else if (!chance(3)) {
          // Yes to some, no to the others. What came of it is for hears()
          const yes = seen.filter(() => !chance(2));
          if (yes.length) decide(yes, true);
          decide(rows(), false);
          expect(rows()).toEqual([]);
        } else {
          decide(seen, true);
          expect(now()).toEqual(wanted);
          expect(rows()).toEqual([]);
        }
        if (chance(2)) continue;
        byHand = true;
        if (!chance(3)) board.todos.splice(chance(board.todos.length + 1), 0, { id: `m${++n}`, text: "mine too", done: true });
        if (!chance(4) && board.todos.length) board.todos.splice(chance(board.todos.length), 1);
        if (!chance(4)) board.todos.reverse();
        if (board.todos.length && !chance(3)) some(board.todos).text = "by hand" + ++n;
        await Promise.resolve();
        if (chance(3)) hears(await read());
      }
    }
    expect(counts.proposed).toBeGreaterThan(200);
    expect(counts.refused).toBeGreaterThan(40);
    expect(counts.late).toBeGreaterThan(40);
  });

  it("speaks MCP", async () => {
    const { ask, all, use } = await start(list());
    const got = async (method: string, params = {}) => (await ask(method, params))[1];
    const hello = async (protocolVersion: string) => (await got("initialize", { protocolVersion, capabilities: {}, clientInfo: { name: "x", version: "1" } })).result;
    expect(await hello("2025-06-18")).toMatchObject({ protocolVersion: "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "jods", version: "7" } });
    expect((await hello("1999-01-01")).protocolVersion).toBe("2025-11-25");
    expect(await all.mcp("", '{"jsonrpc":"2.0","method":"notifications/initialized"}')).toEqual([202]);
    expect((await ask("ping")).slice(0, 2)).toEqual([200, { jsonrpc: "2.0", id: expect.any(Number), result: {} }]);
    expect((await got("tools/list")).result.tools.map((tool: any) => tool.name)).toEqual(["read", "code", "propose", "say"]);
    expect((await got("resources/list")).error.code).toBe(-32601);
    for (const text of ["{", "[]"]) expect((await all.mcp("", text))[0]).toBe(400);
    expect(await use("code")).toBe("the code");
    expect(await use("toString")).toBe("ERROR There is no tool toString");
  });
});

describe.skipIf(!built)("npx jods todo-app.js --agents", () => {
  const run = async (...args: string[]) => {
    const at = mkdtempSync(join(tmpdir(), "jods-agents-"));
    writeFileSync(join(at, "todo-app.js"), `import { store } from "jods";\nimport "./row.js";\n`);
    writeFileSync(join(at, "row.js"), "// what a row has\n");
    writeFileSync(join(at, "secret.js"), "// nobody has loaded this\n");
    const child = spawn(process.execPath, [resolve("bin/jods.mjs"), "todo-app.js", "--port", "0", ...args], { cwd: at, env: { ...process.env, PORT: "" } });
    done.push(() => (child.kill("SIGKILL"), rmSync(at, { recursive: true, force: true })));
    let said = "";
    child.stdout.on("data", (text) => (said += text));
    await vi.waitFor(() => expect(said).toMatch(args.includes("--agents") ? /localhost:\d+\/mcp/ : /localhost:\d+/), { timeout: 9000 });
    return { port: +/localhost:(\d+)/.exec(said)![1], said };
  };
  const send = (port: number, path: string, body: string | null, headers = {}) => new Promise<{ code: number; text: string }>((yes, no) => {
    const answer = (got: any) => {
      let text = "";
      got.on("data", (more: any) => (text += more)).on("end", () => yes({ code: got.statusCode, text }));
    };
    const options = { hostname: "localhost", port, path, headers };
    if (body === null) get(options, answer).on("error", no);
    else request({ ...options, method: "POST" }, answer).on("error", no).end(body);
  });
  const hello = '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"read"}}';

  it("has an address for agents, and says how to connect one", async () => {
    const { port, said } = await run("--agents");
    expect(said).toContain(`claude mcp add --transport http todo-app http://localhost:${port}/mcp`);
    expect((await send(port, "/", null)).text).toContain(`src="/@agents.js"`);
    expect((await send(port, "/@agents.js", null)).code).toBe(200);
    expect((await send(port, "/mcp", hello)).text).toContain(`Nobody has opened the app yet. Open http://localhost:${port} in a browser`);
    const code = async () => JSON.parse((await send(port, "/mcp", hello.replace('"read"', '"code"'))).text).result.content[0].text;
    expect(await code()).toBe(`// ---- todo-app.js\nimport { store } from "jods";\nimport "./row.js";\n\n// ---- row.js\n// what a row has\n`);
    expect((await send(port, "/mcp", '{"jsonrpc":"2.0","method":"notifications/initialized"}'))).toEqual({ code: 202, text: "" });
    expect((await send(port, "/mcp", null)).code).toBe(405);
    expect((await send(port, "/@agents/live", "x")).code).toBe(400);
    expect((await send(port, "/mcp/trip/vienna", hello)).text).toContain("Nobody has opened the app yet");
  });

  it("answers no other website", async () => {
    const { port } = await run("--agents"), bad = { origin: "https://evil.example" };
    expect((await send(port, "/mcp", hello, bad)).code).toBe(403);
    expect((await send(port, "/@agents/live", '{"rows":[],"yes":true}', bad)).code).toBe(403);
    expect((await send(port, "/mcp", hello, { host: "evil.example" })).code).toBe(403);
    expect((await send(port, "/mcp", hello, { origin: `http://localhost:${port}` })).code).toBe(200);
  });

  it("has nothing of it without --agents", async () => {
    const { port } = await run();
    expect((await send(port, "/", null)).text).not.toContain("@agents");
    for (const path of ["/@agents/live", "/@agents.js"]) expect([path, (await send(port, path, null)).code]).toEqual([path, 404]);
    expect((await send(port, "/mcp", hello)).code).toBe(405);
  });
});
