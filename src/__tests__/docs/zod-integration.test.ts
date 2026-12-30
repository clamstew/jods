// docs/docs/zod-integration.md: the rule for changes from other people, as it stands there.
import { readFileSync } from "node:fs";
import { afterEach, expect, it } from "vitest";
import { flush, json, store } from "../../index";
import { sync } from "../../live";
import { serve } from "../../live/server";
import { j } from "../../zod";

const page = readFileSync("docs/docs/zod-integration.md", "utf8");
const code = page.split("## Check data from other people")[1].match(/```js\n([\s\S]*?)```/)![1].replace(/^import .*\n/gm, "");

let stop = () => {};
afterEach(() => stop());

it("lets good changes through, and everything else goes back", async () => {
  const board: any = store({ todos: [{ id: "a", text: "one", done: false }], title: "Ours" });
  const mine: any = store({ todos: [], title: "" });
  // Two ends of a connection
  const [here, there] = [0, 1].map(() => Object.assign(new EventTarget(), { readyState: 1, close() {} })) as any[];
  for (const [from, to] of [[here, there], [there, here]])
    from.send = (data: string) => queueMicrotask(() => to.dispatchEvent(new MessageEvent("message", { data })));
  new Function("j", "serve", "board", "socket", code)(j, serve, board, there);
  stop = sync(mine, () => here);
  const settled = async () => {
    for (let i = 0; i < 20; i++) {
      flush();
      await Promise.resolve();
    }
  };
  await settled();
  expect(json(mine)).toEqual(json(board));

  /** Did the server take it? In the end both have the same. */
  const takes = async (change: () => void) => {
    const before = JSON.stringify(board);
    change();
    await settled();
    expect(json(mine)).toEqual(json(board));
    return JSON.stringify(board) !== before;
  };
  expect(await takes(() => (mine.todos[0].done = true))).toBe(true);
  expect(await takes(() => (mine.todos[0].done = "yes"))).toBe(false);
  expect(await takes(() => (mine.todos[0].text = "x".repeat(201)))).toBe(false);
  expect(await takes(() => (mine.todos[0].extra = 1))).toBe(false);
  expect(await takes(() => delete mine.todos[0].text)).toBe(false);
  expect(await takes(() => (mine.title = "Mine"))).toBe(false);
  expect(await takes(() => mine.todos.push({ id: "b", text: "two" }))).toBe(false);
  expect(await takes(() => mine.todos.push({ id: "b", text: "two", done: false }))).toBe(true);
  expect(await takes(() => mine.todos.reverse())).toBe(true);
  expect(await takes(() => mine.todos.splice(0, 1))).toBe(true);
});
