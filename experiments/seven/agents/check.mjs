// node experiments/seven/agents/check.mjs [picture.png]: two people and an agent in one app. Needs `pnpm build` and `pnpm install` in packages/mcp
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { launch } from "../browser.mjs";

const root = fileURLToPath(new URL("../../../", import.meta.url)), sdk = createRequire((process.env.MCP ?? root + "packages/mcp") + "/package.json");
const part = async (name) => import(pathToFileURL(sdk.resolve("@modelcontextprotocol/sdk/client/" + name).replace("/cjs/", "/esm/")));
const { Client } = await part("index.js"), { StreamableHTTPClientTransport } = await part("streamableHttp.js");

const data = mkdtempSync(join(tmpdir(), "jods-agents-")), port = 4000 + (process.pid % 900), url = `http://localhost:${port}`;
let child;
const start = () => new Promise((ready) => {
  child = spawn(process.execPath, [root + "bin/jods.mjs", root + "experiments/seven/run/todo-app.js", "--port", String(port), "--data", data, "--agents"], { stdio: ["ignore", "pipe", "inherit"] });
  child.stdout.once("data", ready);
});
await start();
const browser = await launch();
process.on("exit", () => (child.kill(), rmSync(data, { recursive: true, force: true })));
setTimeout(() => (console.log("TIME IS UP"), process.exit(1)), 90_000).unref();

let wrong = 0;
const is = (what, a, b) => {
  const fine = JSON.stringify(a) === JSON.stringify(b);
  if (!fine) wrong++;
  console.log(`${fine ? "ok  " : "FAIL"} ${what}${fine ? "" : `\n     ${JSON.stringify(a)}\n     should be ${JSON.stringify(b)}`}`);
};
const until = async (what, ask, b) => {
  let a;
  for (let k = 0; k < 200; k++) {
    a = await ask();
    if (JSON.stringify(a) === JSON.stringify(b)) break;
    await new Promise((later) => setTimeout(later, 50));
  }
  is(what, a, b);
};
const errors = [], person = async (size = { width: 900, height: 640 }) => {
  const page = await (await browser.newContext({ viewport: size })).newPage();
  page.on("pageerror", (error) => errors.push(error.message)).on("console", (one) => one.type() === "error" && errors.push(one.text()));
  await page.goto(url);
  return page;
};
const texts = (page) => page.locator("todo-app li input[type=text]").evaluateAll((all) => all.map((one) => one.value));
const waits = (page) => page.locator("jods-waiting li p").evaluateAll((all) => all.map((one) => one.textContent.trim().replace(/\s+/g, " ")));
const press = (page, text, name) => page.locator("jods-waiting li", { hasText: text }).getByRole("button", { name }).click();

// ---- The agent comes first
const agent = new Client({ name: "check", version: "1" });
await agent.connect(new StreamableHTTPClientTransport(new URL(url + "/mcp")));
const use = async (name, args = {}) => {
  const { content, isError } = await agent.callTool({ name, arguments: args });
  return isError ? "ERROR " + content[0].text : name === "read" ? JSON.parse(content[0].text) : content[0].text;
};
is("the tools", (await agent.listTools()).tools.map((tool) => tool.name), ["read", "code", "propose", "say"]);
is("nobody was here yet, and it says what to do", (await use("read")).startsWith("ERROR Nobody has opened the app yet"), true);

const ann = await person(), ben = await person({ width: 375, height: 660 });
for (const text of ["Milk", "Call Ben", "Rent a room"]) {
  await ann.fill("#new", text);
  await ann.keyboard.press("Enter");
}
await until("both people have three tasks", () => texts(ben), ["Milk", "Call Ben", "Rent a room"]);
is("nothing waits, and nothing of it is on the page", await ann.locator("jods-waiting aside").count(), 0);

const { data: { todos } } = await use("read"), [milk, call, rent] = todos.map((one) => one.id);
is("the agent reads what the page shows", todos.map((one) => one.text), ["Milk", "Call Ben", "Rent a room"]);
is("the agent can read the code", (await use("code")).includes("crypto.randomUUID()"), true);

// ---- Ann types while the agent proposes
const field = ann.locator("todo-app li input[type=text]").nth(2);
await field.click();
await field.press("End");
await ann.keyboard.type(" for");
const said = await use("propose", { changes: [
  { op: "set", path: ["todos", milk, "text"], value: "Oat milk" }, { op: "set", path: ["todos", rent, "done"], value: true },
  { op: "add", path: ["todos"], value: { text: "Buy a cake", done: false }, before: call }, { op: "remove", path: ["todos", call], why: "he is here already" },
] });
await ann.keyboard.type(" 20 people");
is("the agent hears what waits", said.startsWith("4 changes wait for a yes in the page"), true);
const all = ["text Milk Oat milk", "todos › new Buy a cake", "todos › remove Call Ben “he is here already”", "Rent a room for 20 people › done ☐ ☑"];
await until("Ann sees it", async () => (await waits(ann)).sort(), [...all].sort());
await until("Ben sees it on his phone", async () => (await waits(ben)).sort(), [...all].sort());
is("and the list is as it was, with what Ann typed", await texts(ann), ["Milk", "Call Ben", "Rent a room for 20 people"]);
is("the focus of Ann is still in her field", await ann.evaluate(() => document.activeElement.value), "Rent a room for 20 people");
is("it fits on the phone", await ben.locator("jods-waiting aside").evaluate((one) => { const { left, right, top } = one.getBoundingClientRect(); return left >= 0 && right <= innerWidth && top >= 0; }), true);
if (process.argv[2]) await ann.screenshot({ path: process.argv[2] });

await press(ben, "Buy a cake", "Yes");
await until("Ben says yes to one: everybody has it", () => texts(ann), ["Milk", "Buy a cake", "Call Ben", "Rent a room for 20 people"]);
await until("the others still wait", async () => (await waits(ann)).length, 3);
await ann.locator("jods-waiting input").fill("We all like cows");
await press(ann, "Oat milk", "No");
await until("Ann says no to one, and why: it is gone", async () => (await waits(ben)).sort(), ["Rent a room for 20 people › done ☐ ☑", "todos › remove Call Ben “he is here already”"]);
const later = await use("read");
is("the agent can see what they said", later.decided.map((one) => [one.yes, one.op, one.said]), [[true, "add", undefined], [false, "set", "We all like cows"]].map(([yes, op, said]) => [yes, op, said]));
is("and what they changed since the last answer", later.changed, [{ op: "set", path: ["todos", rent, "text"], was: "Rent a room for", value: "Rent a room for 20 people" }]);
is("it knows that two people are there", later.people, 2);

await ann.reload();
await until("after a reload the rest still waits", async () => (await waits(ann)).length, 2);

// ---- The server is killed while something waits, and before the agent has heard an answer
await use("propose", { changes: [{ op: "set", path: ["todos", milk, "done"], value: true, why: "it is in the fridge" }] });
await until("one more", async () => (await waits(ben)).length, 3);
await ben.locator("jods-waiting input").fill("That is the old one");
await press(ben, "fridge", "No");
await until("Ben says no", async () => (await waits(ann)).length, 2);
child.kill("SIGKILL");
await new Promise((over) => child.once("exit", over));
await until("the pages notice that the server is gone", () => ann.locator("#status").textContent(), "offline");
await start();
await until("and that it is back", () => ann.locator("#status").textContent(), "online");
await until("the same still waits", async () => (await waits(ann)).sort(), ["Rent a room for 20 people › done ☐ ☑", "todos › remove Call Ben “he is here already”"]);
const back = await use("read");
is("for the agent too", back.waiting.map((one) => one.op).sort(), ["remove", "set"]);
is("it hears what Ben said before", back.decided.map((one) => [one.yes, one.path.at(-1), one.said]), [[false, "done", "That is the old one"]]);

// ---- They talk
await use("say", { text: "Is the room for Friday or for Saturday?" });
const note = (page) => page.locator("jods-waiting div p").allTextContents();
await until("both see what the agent asks", async () => [await note(ann), await note(ben)], [["Is the room for Friday or for Saturday?"], ["Is the room for Friday or for Saturday?"]]);
const said2 = use("read", { wait: true });
await ann.locator("jods-waiting input").fill("Ask Mia for a key");
await ann.locator("jods-waiting input").press("Enter");
is("a message of a person ends the waiting", (await said2).said, ["Ask Mia for a key"]);
const end = use("read", { wait: true });
await ann.locator("jods-waiting").getByRole("button", { name: "Yes to all" }).click();
is("the agent waits until everything is decided", (await end).decided.map((one) => one.yes), [true, true]);
await until("yes to all", () => texts(ben), ["Milk", "Buy a cake", "Rent a room for 20 people"]);
is("the box is ticked for both", await ben.locator("todo-app li input[type=checkbox]").evaluateAll((boxes) => boxes.map((one) => one.checked)), [false, false, true]);
is("the question is gone too", await note(ben), []);
await until("nothing waits any more", () => ann.locator("jods-waiting aside").count(), 0);
await ann.locator("#undo").isDisabled().then((off) => is("Ann cannot undo what the agent did: it was not hers", off, true));
is("no error on the pages, except that the server was away", errors.filter((one) => !/ERR_CONNECTION|ERR_INCOMPLETE|terminated unexpectedly|WebSocket connection|WebSocket network|establish a connection|connect to|connection to http|interrupted/i.test(one)), []);

await agent.close();
await browser.close();
console.log(wrong ? `${wrong} wrong` : "All right");
process.exit(wrong ? 1 : 0);
