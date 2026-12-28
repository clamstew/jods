// node scripts/trial/undo-issues.mjs [dist]
// The undo cases of #440, #445 and #474, then the four mistakes that the review of step 1 found.
// 5.2.1 and `next`: only the last one is right. Step 1 (497e216c9): the first three are right, the other four are not yet.
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
const dist = resolve(process.argv[2] ?? "dist");
const { store } = await import(pathToFileURL(dist + "/index.js").href);
const { history } = await import(pathToFileURL(dist + "/history.js").href);

const pause = () => new Promise((done) => setTimeout(done, 5));
let wrong = 0;
async function check(name, run) {
  let result;
  try {
    result = await run();
  } catch (error) {
    result = "THROWS " + error.message;
  }
  if (result !== true) wrong++;
  console.log(result === true ? "ok   " : "WRONG", name, result === true ? "" : `(${result})`);
}
/** A store with undo, one change, one undo() */
async function undone(start, change) {
  const s = store(start), h = history(s);
  await pause();
  change(s);
  await pause();
  h.undo();
  await pause();
  return s;
}

await check("#440 a row that the app keeps is still the row in the store after undo", async () => {
  let row;
  const s = await undone({ rows: [{ n: 1 }] }, (s) => ((row = s.rows[0]).n = 2));
  row.n = 9;
  return s.rows[0].n === 9 || `the store has ${s.rows[0].n}`;
});
await check("#445 a store in a store is still the same store after undo", async () => {
  const cart = store({ n: 1 });
  const s = await undone({ cart }, (s) => (s.cart.n = 2));
  cart.n = 7;
  return s.cart.n === 7 || `it has ${s.cart.n}, a copy`;
});
await check("#474 one handler with two writes is one step", async () => {
  const s = await undone({ list: ["a", "b"], log: [] }, (s) => s.log.push(s.list.shift()));
  return (s.list.length === 2 && !s.log.length) || `half of it: ${JSON.stringify(s)}`;
});

await check("a Map that was replaced comes back", async () => {
  const s = await undone({ m: new Map([[1, 1]]) }, (s) => (s.m = new Map([[1, 1], [2, 2]])));
  return s.m.size === 1 || `size ${s.m.size}`;
});
await check("a BigInt comes back", async () => {
  const s = await undone({ n: 1n }, (s) => (s.n = 2n));
  return s.n === 1n || String(s.n);
});
await check("a new key with undefined goes away", async () => {
  const s = await undone({ a: 1 }, (s) => (s.b = undefined));
  return !("b" in s) || "it is still there";
});
await check("history(s, { active: false }).destroy() does not throw", () => {
  history(store({ n: 1 }), { active: false }).destroy();
  return true;
});
console.log(wrong ? `${wrong} wrong` : "all right");
process.exitCode = wrong ? 1 : 0;
