// node hints.mjs, after `pnpm build` in the root: the hints of `jods/live` in development. Each comes once, ordinary code gets none, and a published app has none
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
if (!process.env.MODE) process.exit(["development", "production"].map((MODE) => spawnSync(process.execPath, ["--conditions=" + MODE, fileURLToPath(import.meta.url)], { stdio: "inherit", env: { ...process.env, MODE } }).status).some(Boolean) ? 1 : 0);

const { store, flush } = await import("jods"), { sync } = await import("jods/live"), { serve } = await import("jods/live/server"), dev = process.env.MODE === "development";
const said = []; console.warn = (text) => said.push(text);
let fails = 0;
const is = (what, words) => {
  const right = dev ? said.length === words.length && words.every((w, i) => said[i].includes(w)) : !said.length;
  if (!right) fails++;
  console.log(right ? "ok   " : "WRONG", dev ? "development:" : "production: ", what, right ? "" : `\n      said ${JSON.stringify(said)}`);
  said.length = 0;
};
/** A page with a server, connected */
const pair = (data, options) => {
  const end = () => ({ on: [], q: [], readyState: 1, addEventListener(t, f) { if (t === "message") this.on.push(f); }, removeEventListener() {} });
  const a = end(), b = end(), server = store(structuredClone(data)), page = store(structuredClone(data));
  a.send = (x) => b.q.push(x); b.send = (x) => a.q.push(x);
  serve(server, b, options);
  const stop = sync(page, () => a), run = () => { flush(); while (a.q.length || b.q.length) { for (const w of [b, a]) if (w.q.length) { const data = w.q.shift(); w.on.forEach((f) => f({ data })); } flush(); } };
  run();
  return { page, server, run, stop };
};
const row = (id, text = "") => ({ id, text, done: false });

{ // Ordinary code
  const { page, server, run, stop } = pair({ title: "", tasks: [row(1), row(2)], tags: ["a"], current: null }, { canWrite: () => true });
  page.title = "Board"; page.tasks.push(row(crypto.randomUUID())); run();
  page.tasks[0].done = true; page.tasks.splice(1, 1); page.tasks.push(row(Date.now())); run();
  page.tags.push("b"); page.current = page.tasks[0].id; page.tasks.reverse(); page.tasks = page.tasks.filter((t) => !t.done); run();
  server.tasks[0].text = "by the server"; server.tasks.push(row(3)); run();
  is("ordinary code: nothing", []); stop();
}
{
  const { page, run, stop } = pair({ tasks: [row(1)] });
  page.tasks.push(row(2)); run(); page.tasks.push(row(3)); run();
  is("a counter as id, once", ["A new row in tasks has the id 2"]); stop();
}
{
  const { page, run, stop } = pair({ steps: [{ text: "one" }] });
  page.steps.push({ text: "two" }); run(); page.steps.push({ text: "three" }); run();
  is("rows without an id, once", ["Not every row in steps has an id"]); stop();
}
{
  const { page, server, run, stop } = pair({ title: "Board", name: "" }, { canWrite: ([key]) => key !== "title" });
  page.title = "mine"; page.name = "a"; run(); page.title = "again"; run();
  is("the server says no, once", ["did not take the change of title"]);
  if (page.title !== "Board" || server.name !== "a") fails++, console.log("WRONG", page, server);
  stop();
}
{
  const { page, run, stop } = pair({ tasks: [row("a"), row("b")], current: null });
  page.current = page.tasks[1]; run(); page.tasks[1].done = true; run();
  is("one object at two places", ["current is the same object as tasks.1"]); stop();
}
console.log(fails ? `${fails} WRONG` : "All right");
process.exit(fails ? 1 : 0);
