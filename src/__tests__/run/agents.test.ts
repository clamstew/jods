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
const start = async (data: any, more: Record<string, any> = {}) => {
  const { flush, json, store } = await import(resolve("dist/index.js")), { agents } = await import(resolve("bin/agents.mjs"));
  const rooms: Record<string, any> = Object.fromEntries(Object.entries<any>({ "/live": data, ...more }).map(([at, one]) => [at, store(one)]));
  const all = agents({ names: () => Object.keys(rooms), room: (at: string) => rooms[at], code: () => "the code", url: () => "http://localhost:3000", version: "7" });
  let id = 0;
  const ask = (method: string, params?: any) => all.mcp(JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params }));
  const use = (name: string, args = {}) => {
    const [, { result }] = ask("tools/call", { name, arguments: args });
    flush();
    return (result.isError ? "ERROR " : "") + result.content[0].text;
  };
  const propose = (...changes: any[]) => use("propose", { changes });
  const read = (args = {}) => JSON.parse(use("read", args));
  const decide = (rows: any[], yes: boolean) => (all.decide(JSON.parse(JSON.stringify({ rows, yes }))), flush());
  return { all, ask, use, propose, read, decide, board: rooms["/live"], rooms, now: () => json(rooms["/live"]), rows: () => json(all.waiting).rows };
};
const list = () => ({ title: "Party", todos: [{ id: "a", text: "Milk", done: false }, { id: "b", text: "Call Ben", done: false }], tags: ["home"] });

describe.skipIf(!built)("an agent in the app", () => {
  it("proposes, and nothing changes until somebody says yes", async () => {
    const { propose, read, decide, now, rows } = await start(list());
    expect(read()).toEqual({ data: list(), waiting: [], decided: [] });
    expect(propose({ op: "set", path: ["todos", "a", "text"], value: "Oat milk" }, { op: "add", path: ["todos"], value: { text: "Cake", done: false } }, { op: "remove", path: ["todos", "b"] })).toContain("3 changes wait");
    expect(now()).toEqual(list());
    expect(rows().map((row: any) => [row.kind, row.name, row.where])).toEqual([["set", "", ["Milk", "text"]], ["remove", "Call Ben", ["todos"]], ["add", "Cake", ["todos"]]]);
    decide(rows().filter((row: any) => row.kind !== "remove"), true);
    expect(now().todos.map((row: any) => row.text)).toEqual(["Oat milk", "Cake", "Call Ben"]);
    decide(rows(), false);
    expect(now().todos.map((row: any) => row.text)).toEqual(["Oat milk", "Cake", "Call Ben"]);
    expect(rows()).toEqual([]);
    expect(read().decided.map((one: any) => [one.yes, one.kind])).toEqual([[true, "set"], [true, "add"], [false, "remove"]]);
  });

  it("can do each kind of change", async () => {
    const { propose, decide, now, rows } = await start({ ...list(), who: { name: "Pip", age: 7 } });
    propose(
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
    propose(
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

  it("proposes all or nothing, and says what is wrong", async () => {
    const { propose, rows, read } = await start(list()), fine = { op: "set", path: ["title"], value: "x" };
    expect(propose(fine, { op: "set", path: ["todos", "z", "text"], value: "x" })).toBe('ERROR Nothing is proposed. Change 2: There is nothing at ["todos","z"]. There is: ["a","b"]');
    expect(propose(fine, { op: "add", path: ["title"], value: "x" })).toContain('Change 2: ["title"] is not a list');
    expect(propose({ op: "add", path: ["todos"], value: { id: "a", text: "again" } })).toContain('There is a row "a" already');
    expect(propose({ op: "add", path: ["todos"], value: { text: "x" }, before: "z" })).toContain('before: there is no row "z"');
    expect(propose({ op: "remove", path: ["nothing"] })).toContain('There is nothing at ["nothing"]. There is: ["title","todos","tags"]');
    expect(propose({ op: "set", path: ["title"] })).toContain("set needs a value");
    expect(propose({ op: "rename", path: ["title"], value: "x" })).toContain("op is one of set, add, remove, move");
    expect(propose({ op: "set", path: [], value: {} })).toContain("path is a list of keys that is not empty");
    expect(propose({ op: "set", path: ["title", "x"], value: 1 })).toContain('["title"] is a value and has no keys');
    expect(propose()).toContain("ERROR changes is a list that is not empty");
    expect(propose({ op: "set", path: ["__proto__", "x"], value: 1 })).toContain("ERROR A key with this name is not possible");
    expect([rows(), read().waiting]).toEqual([[], []]);
    expect(({} as any).x).toBeUndefined();
  });

  it("leaves alone what people did in the meantime", async () => {
    const { propose, board, now, rows, decide } = await start(list());
    propose({ op: "set", path: ["todos", "b", "done"], value: true });
    board.todos.unshift({ id: "n", text: "First", done: false });
    board.todos[2].text = "Call Bea";
    await Promise.resolve();
    decide(rows(), true);
    expect(now().todos).toEqual([{ id: "n", text: "First", done: false }, { id: "a", text: "Milk", done: false }, { id: "b", text: "Call Bea", done: true }]);
  });

  it("a yes counts only for what that person saw", async () => {
    const { propose, board, now, rows, decide } = await start(list());
    propose({ op: "set", path: ["todos", "a", "text"], value: "Oat milk" });
    const seen = rows();
    propose({ op: "set", path: ["todos", "a", "text"], value: "Rum" });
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
    decide([{ ...seen[0], address: "/other" }], true); // nothing there
  });

  it("says which store it needs, if there are more", async () => {
    const { use, read, rows } = await start(list(), { "/board/1": { cards: [] } });
    expect(use("read")).toBe('ERROR The app has more than one store. Say which one with "address": /live, /board/1');
    expect(read({ address: "/board/1" }).data).toEqual({ cards: [] });
    use("propose", { address: "/board/1", changes: [{ op: "add", path: ["cards"], value: { title: "Hi" } }] });
    expect(rows()).toMatchObject([{ address: "/board/1", name: "Hi", is: { id: expect.stringMatching(/^[\da-f-]{36}$/), title: "Hi" } }]);
    expect(use("read", { address: "/nope" })).toContain("ERROR");
  });

  it("by chance: all accepted is what plain JavaScript does, and nothing else ever changes the data", async () => {
    let seed = Number(process.env.SEED ?? 1);
    const chance = (n: number) => ((seed = (seed * 48271) % 2147483647) >>> 4) % n, some = (all: any[]) => all[chance(all.length)];
    const copy = (data: any) => JSON.parse(JSON.stringify(data)), counts = { proposed: 0, refused: 0, late: 0 };
    for (let program = 0; program < 150; program++) {
      let n = 0;
      const row = (): any => ({ id: `r${program}-${++n}`, text: some(["Milk", "Bread", "Cake", ""]), done: !chance(2), ...(chance(3) ? {} : { parts: [{ id: `p${++n}`, name: "x" }] }) });
      const { propose, board, now, rows, decide } = await start({ title: "t", todos: [row(), row(), row()].slice(chance(3)), who: { name: "Pip" } });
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
        const said = propose(...asked);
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
          const title = (board.title = "mine" + ++n);
          board.todos.push({ id: `m${++n}`, text: "mine", done: false });
          await Promise.resolve();
          decide(seen, true);
          expect(now().todos.map((task: any) => task.id)).toContain(`m${n}`);
          expect(now().title).toBe(title);
          decide(rows(), false);
        } else {
          decide(seen, true);
          expect(now()).toEqual(wanted);
          expect(rows()).toEqual([]);
        }
      }
    }
    expect(counts.proposed).toBeGreaterThan(200);
    expect(counts.refused).toBeGreaterThan(40);
    expect(counts.late).toBeGreaterThan(40);
  });

  it("speaks MCP", async () => {
    const { ask, all, use } = await start(list());
    const hello = (protocolVersion: string) => ask("initialize", { protocolVersion, capabilities: {}, clientInfo: { name: "x", version: "1" } })[1].result;
    expect(hello("2025-06-18")).toMatchObject({ protocolVersion: "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "jods", version: "7" } });
    expect(hello("1999-01-01").protocolVersion).toBe("2025-11-25");
    expect(all.mcp('{"jsonrpc":"2.0","method":"notifications/initialized"}')).toEqual([202]);
    expect(ask("ping")).toEqual([200, { jsonrpc: "2.0", id: expect.any(Number), result: {} }]);
    expect(ask("tools/list")[1].result.tools.map((tool: any) => tool.name)).toEqual(["read", "code", "propose"]);
    expect(ask("resources/list")[1].error.code).toBe(-32601);
    expect(all.mcp("{")[0]).toBe(400);
    expect(all.mcp("[]")[0]).toBe(400);
    expect(use("code")).toBe("the code");
    expect(use("toString")).toBe("ERROR There is no tool toString");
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
    expect(await code()).toBe(`import { store } from "jods";\nimport "./row.js";\n`);
    await send(port, "/row.js", null);
    expect(await code()).toBe(`// ---- todo-app.js\nimport { store } from "jods";\nimport "./row.js";\n\n// ---- row.js\n// what a row has\n`);
    expect((await send(port, "/mcp", '{"jsonrpc":"2.0","method":"notifications/initialized"}'))).toEqual({ code: 202, text: "" });
    expect((await send(port, "/mcp", null)).code).toBe(405);
    expect((await send(port, "/@agents", "x")).code).toBe(400);
  });

  it("answers no other website", async () => {
    const { port } = await run("--agents"), bad = { origin: "https://evil.example" };
    expect((await send(port, "/mcp", hello, bad)).code).toBe(403);
    expect((await send(port, "/@agents", '{"rows":[],"yes":true}', bad)).code).toBe(403);
    expect((await send(port, "/mcp", hello, { host: "evil.example" })).code).toBe(403);
    expect((await send(port, "/mcp", hello, { origin: `http://localhost:${port}` })).code).toBe(200);
  });

  it("has nothing of it without --agents", async () => {
    const { port } = await run();
    expect((await send(port, "/", null)).text).not.toContain("@agents");
    for (const path of ["/mcp", "/@agents", "/@agents.js"]) expect([path, (await send(port, path, null)).code]).toEqual([path, 404]);
  });
});
