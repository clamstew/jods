// @vitest-environment node
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { get } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { store } from "../../index";
import { sync } from "../../live";

const command = resolve("bin/jods.mjs"), done: (() => void)[] = [];
afterEach(() => done.splice(0).reverse().forEach((stop) => stop()));

const folder = (files: Record<string, string>) => {
  const at = mkdtempSync(join(tmpdir(), "jods-run-"));
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(join(at, name, ".."), { recursive: true });
    writeFileSync(join(at, name), text);
  }
  done.push(() => rmSync(at, { recursive: true, force: true }));
  return at;
};
let NODE_ENV = "development";
const run = async (cwd: string, ...args: string[]) => {
  const child = spawn(process.execPath, [command, ...args], { cwd, env: { ...process.env, PORT: "", NODE_ENV } });
  let said = "";
  child.stdout.on("data", (text) => (said += text));
  child.stderr.on("data", (text) => (said += text));
  const over = new Promise<number | null>((yes) => child.on("exit", yes)), stop = () => (child.kill("SIGKILL"), over);
  done.push(() => void stop());
  await Promise.race([over, vi.waitFor(() => expect(said).toContain("http://localhost:"), { timeout: 9000 })]);
  return { url: /http:\/\/localhost:\d+/.exec(said)?.[0] ?? "", said: () => said, over, stop };
};
/** fetch() makes `..` go away, and does not let us choose the name of the host. */
const ask = (url: string, path: string, headers = {}) => new Promise<{ code: number; text: string }>((yes, no) => {
  const { hostname, port } = new URL(url);
  get({ hostname, port, path, headers }, (answer) => {
    let text = "";
    answer.on("data", (more) => (text += more)).on("end", () => yes({ code: answer.statusCode!, text }));
  }).on("error", no);
});
const free = ["--port", "0"], app = `import { store } from "jods";\n`;

describe.skipIf(!existsSync("dist/live-server.js"))("npx jods todo-app.js", () => {
  it("makes a page from one file", async () => {
    const { url } = await run(folder({ "todo-app.js": app, "todo-app.css": "p { color: red }" }), "todo-app.js", ...free), { text } = await ask(url, "/");
    expect(text).toContain("<todo-app></todo-app>");
    expect(text).toContain(`<script type="module" src="/todo-app.js"></script>`);
    expect(text).toContain(`<link rel="stylesheet" href="/todo-app.css">`);
    expect(await ask(url, "/todo-app.js")).toEqual({ code: 200, text: app });
    const { imports } = JSON.parse(/<script type="importmap">(.*?)<\/script>/.exec(text)![1]);
    expect(Object.keys(imports)).toEqual(expect.arrayContaining(["jods", "jods/web", "jods/live", "jods/history"]));
    for (const file of Object.values<string>(imports)) expect([file, (await ask(url, file)).code]).toEqual([file, 200]);
  });

  it("takes an index.html, if there is one", async () => {
    const { url } = await run(folder({ "app.js": app, "index.html": `<!doctype html><h1>Mine</h1><script type="module" src="app.js"></script>` }), "app.js", ...free), { text } = await ask(url, "/");
    expect(text.indexOf("importmap")).toBeGreaterThan(text.indexOf("<h1>Mine</h1>"));
    expect(text.indexOf("importmap")).toBeLessThan(text.indexOf("app.js"));
  });

  it("gives nothing else", async () => {
    const at = folder({ "in/todo-app.js": app, "in/.env": "SECRET=1", "in/notes": "no type", "secret.js": "1" }), { url, said } = await run(join(at, "in"), "todo-app.js", ...free);
    for (const path of ["/.env", "/../secret.js", "/%2e%2e/secret.js", "/..%2fsecret.js", "/..%5csecret.js", "/@jods/../package.json", "/@jods/%2e%2e/package.json", "/notes", "/", "/%", "//", "/%00.js"]) {
      const { code, text } = await ask(url, path), page = ["/", "/notes", "/%"].includes(path);
      expect([path, page ? code : code >= 400]).toEqual([path, page ? 200 : true]);
      expect(text).not.toMatch(/SECRET|devDependencies|no type/);
    }
    expect((await ask(url, "/todo-app.js", { host: "evil.example" })).code).toBe(403);
    expect((await ask(url, "/todo-app.js", { host: "127.0.0.1" })).code).toBe(200);
    expect(said()).not.toContain("throw");
  });

  it("gives only files that the app names", async () => {
    const { url, said } = await run(folder({
      "todo-app.js": `import { store } from "jods";\nimport "./parts/row.js"; fetch("data.json"); import("./later.js");\nconst src = "/img/" + 1 + ".svg";`,
      "todo-app.css": "p { background: url(paper.txt) }",
      "parts/row.js": `export { a } from "../a.ts"; new Worker("/parts/work.js?v=1");`,
      "a.ts": "export const a = 1;", "parts/work.js": "1", "later.js": `import("./parts/late.js")`, "parts/late.js": "1", "data.json": "[]", "paper.txt": "x", "img/1.svg": "<svg/>",
      "package.json": "{}", "customers.json": "[]", "server.js": "1", "parts/data.json": "1", "index.js": "1", "a.js": "1",
    }), "todo-app.js", ...free);
    const code = async (...paths: string[]) => Promise.all(paths.map(async (path) => `${path} ${(await fetch(url + path)).status}`));
    const mine = ["/todo-app.js", "/todo-app.css", "/parts/row.js", "/a.ts", "/parts/work.js", "/later.js", "/parts/late.js", "/data.json", "/paper.txt", "/img/1.svg", "/@jods/index.js"];
    expect(await code(...mine)).toEqual(mine.map((path) => `${path} 200`));
    const others = ["/package.json", "/customers.json", "/server.js", "/index.js", "/a.js", "/parts/row.css"];
    expect(await code(...others)).toEqual(others.map((path) => `${path} 404`));
    expect(said()).toContain("/customers.json is there, but no file of the app names it");
    expect(said()).not.toContain("row.css");
    // What the page needs at once is loaded at once. What comes later is not
    const { text } = await ask(url, "/"), first = [...text.matchAll(/modulepreload" href="(.*?)"/g)].map(([, path]) => path);
    expect(first).toEqual(expect.arrayContaining(["/todo-app.js", "/parts/row.js", "/a.ts"]));
    expect(first.filter((path) => !path.startsWith("/@jods/"))).toHaveLength(3);
    expect(first.some((path) => path.startsWith("/@jods/"))).toBe(true);
  });

  it("has the same page at every address, so that each can have its own data", async () => {
    const { url } = await run(folder({ "todo-app.js": app }), "todo-app.js", ...free), { text } = await ask(url, "/");
    for (const path of ["/trip/vienna", "/trip/vienna/", "/?a=1", "/a%20b"]) expect(await ask(url, path)).toEqual({ code: 200, text });
    for (const path of ["/trip/vienna.html", "/@nothing", "/a/.b"]) expect([path, (await ask(url, path)).code]).toEqual([path, 404]);
    expect((await fetch(url, { method: "POST", body: "x" })).status).toBe(405);
  });

  it("packs what is long, if the browser wants it", async () => {
    const long = `import { store } from "jods"; // ${"é".repeat(2000)}\n`, { url } = await run(folder({ "todo-app.js": long, "a.js": "" }), "todo-app.js", ...free);
    const packed = await fetch(url + "/todo-app.js");
    expect([packed.headers.get("content-encoding"), await packed.text()]).toEqual(["gzip", long]);
    expect((await ask(url, "/todo-app.js")).text).toBe(long);
    expect((await fetch(url + "/@changes", { headers: { "accept-encoding": "gzip" } })).headers.get("content-encoding")).toBeNull();
  });

  it("knows what the page needs to open without the server", async () => {
    NODE_ENV = "production";
    done.push(() => (NODE_ENV = "development"));
    const { url } = await run(folder({ "todo-app.js": `import "./part.js";`, "part.js": app, "other.json": "1" }), "todo-app.js", ...free), { text } = await ask(url, "/@offline.js");
    const files: string[] = JSON.parse(/files = (\[.*?\])/.exec(text)![1]);
    expect(files).toEqual(expect.arrayContaining(["/", "/todo-app.js", "/part.js", "/@jods/index.js"]));
    expect(files).not.toContain("/other.json");
    for (const file of files) expect([file, (await ask(url, file)).code]).toEqual([file, 200]);
    expect((await ask(url, "/")).text).toContain("/@offline.js");
  });

  // Node has this since version 22
  it.skipIf(!globalThis.WebSocket)("shares what the page begins with, and keeps it over a new start", async () => {
    const at = folder({ "todo-app.js": app });
    let { url, stop } = await run(at, "todo-app.js", ...free);
    const open = (path = "/live") => {
      const list: any = store({ todos: [] as any[] }), link = sync(list, url.replace("http", "ws") + path);
      done.push(link);
      return { list, link };
    };
    const a = open(), b = open(), other = open("/another");
    a.list.todos.push({ id: "1", text: "Milk 🥛" });
    await vi.waitFor(() => expect(b.list.todos).toEqual([{ id: "1", text: "Milk 🥛" }]), { timeout: 4000 });
    b.list.todos[0].text = "x".repeat(70_000);
    await vi.waitFor(() => expect(a.list.todos[0].text).toHaveLength(70_000), { timeout: 4000 });
    expect(other.list.todos).toEqual([]);
    expect(readdirSync(join(at, ".jods")).sort()).toEqual([".gitignore", "another.jsonl", "live.jsonl"]);
    expect(readFileSync(join(at, ".jods/.gitignore"), "utf8")).toBe("*\n");
    [a, b, other].forEach(({ link }) => link());
    await stop();
    ({ url, stop } = await run(at, "todo-app.js", ...free));
    const c = open();
    await vi.waitFor(() => expect(c.list.todos).toHaveLength(1), { timeout: 4000 });
  });

  /** What the server says to somebody who wants to share with it. */
  const knock = (url: string) => (headers: object, path = "/live") => new Promise((yes) => {
    const { port } = new URL(url), key = "dGhlIHNhbXBsZSBub25jZQ==";
    const request = get({ hostname: "localhost", port, path, headers: { connection: "Upgrade", upgrade: "websocket", "sec-websocket-key": key, "sec-websocket-version": "13", ...headers } });
    request.on("upgrade", (answer, tcp) => (tcp.destroy(), yes(answer.statusCode))).on("response", (answer) => yes(answer.statusCode)).on("error", () => yes(0));
  });

  it("does not let another website in", async () => {
    const { url } = await run(folder({ "todo-app.js": app }), "todo-app.js", ...free), code = knock(url);
    expect(await code({ origin: url })).toBe(101);
    expect(await code({})).toBe(101); // not a browser
    for (const origin of ["https://evil.example", "http://localhost:1", "null"]) expect([origin, await code({ origin })]).toEqual([origin, 403]);
    for (const name of ["evil.example", "my-mac.local"]) expect([name, await code({ origin: `http://${name}`, host: name })]).toEqual([name, 403]);
    expect(await code({}, "/" + "x".repeat(300))).toBe(404); // too long for a file
    expect(await code({}, "/list/%2e%2e")).toBe(101);
  });

  it("--host lets others in, --name one name of your own", async () => {
    const code = knock((await run(folder({ "todo-app.js": app }), "todo-app.js", ...free, "--host")).url);
    for (const [name, want] of [["192.168.1.7:3000", 101], ["my-mac.local", 101], ["evil.example", 403]]) expect([name, await code({ origin: `http://${name}`, host: name })]).toEqual([name, want]);
    const named = knock((await run(folder({ "todo-app.js": app }), "todo-app.js", ...free, "--name", "todo.example.com")).url);
    expect(await named({ origin: "https://todo.example.com", host: "todo.example.com" })).toBe(101);
    expect(await named({ origin: "https://todo.example.com", host: "localhost" })).toBe(101); // a proxy in front of it
    expect(await named({ origin: "https://evil.example", host: "todo.example.com" })).toBe(403);
    expect(await named({ origin: "http://evil.example", host: "evil.example" })).toBe(403);
  });

  it("loads the page again when a file of it changes", async () => {
    const at = folder({ "todo-app.js": app, "other.js": "", "part.js": "" }), { url } = await run(at, "todo-app.js", ...free);
    let news = 0;
    const request = get(url + "/@changes", (answer) => answer.on("data", (text) => (news += /data:/.test(text) ? 1 : 0)));
    done.push(() => request.destroy());
    await ask(url, "/todo-app.js");
    writeFileSync(join(at, "other.js"), "1"); // nobody has loaded it
    await new Promise((yes) => setTimeout(yes, 300));
    expect(news).toBe(0);
    writeFileSync(join(at, "todo-app.js"), app + "//");
    await vi.waitFor(() => expect(news).toBe(1), { timeout: 3000 });
  });

  it("says what is wrong", async () => {
    const at = folder({ "todo-app.js": app });
    expect((await run(at)).said()).toContain("npx jods todo-app.js");
    expect((await run(at, "nothing.js")).said()).toContain("There is no ");
    const { url } = await run(at, "todo-app.js", ...free);
    expect((await run(at, "todo-app.js", "--port", new URL(url).port)).said()).toContain("Something else is on port");
  });
});
