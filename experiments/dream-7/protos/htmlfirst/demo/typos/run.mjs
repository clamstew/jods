// Twenty mistakes in the packing page, one at a time. Who finds each one: the checker, or the page itself when it starts?
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { check } from "../../lib/check.mjs";
import { resolve } from "node:path";
const root = resolve(import.meta.dirname, "../.."),
  html = readFileSync(root + "/apps/packing/index.html", "utf8");
export const mistakes = [
  ["name of a function", 'left()"', 'lef()"'],
  ["name of a field of an item", "item.packed", "item.paked"],
  ["name of an item", "move(item, 1)", "move(itm, 1)"],
  ["name in each", "list.items", "list.item"],
  ["name of an event", '@click="steps.undo()"', '@clik="steps.undo()"'],
  ["name of an attribute", ':disabled="!steps.canUndo()"', ':disbled="!steps.canUndo()"'],
  ["function without call in text", ':text="left()"', ':text="left"'],
  ["function without call in an event", '"remove(item)"', '"remove"'],
  ["argument of a wrong type", "move(item, 1)", "move(item, 'down')"],
  ["argument missing", "move(item, 1)", "move(item)"],
  ["argument that move() does not know", "move(item, 1)", "move(item, 2)"],
  [
    "checkbox bound to a text",
    'data-testid="packed" bind="item.packed"',
    'data-testid="packed" bind="item.name"',
  ],
  ["text field bound to a boolean", 'bind.lazy="item.name"', 'bind.lazy="item.packed"'],
  ["an operator", ':text="left()"', ':text="left() + 1"'],
  ["an object as text", ':text="left()"', ':text="list"'],
  ["if without a function call", ':disabled="!steps.canUndo()"', ':disabled="!steps.canUndo"'],
  ["bind to something that is no path", 'bind="draft.name"', 'bind="draft"'],
  ["wrong name of a directive", 'bind="draft.name"', 'bnd="draft.name"'],
  ["bracket missing", '"steps.undo()"', '"steps.undo("'],
  ["text that people see before the script", '<span :text="left()">0</span> left', "{left()} left"],
];
if (process.argv[1] === import.meta.filename) {
  const lib = (f) => [root + "/lib/" + f];
  const paths = {
    jods: lib("index.ts"),
    "jods/saved": lib("saved.ts"),
    "jods/history": lib("history.ts"),
  };
  mkdirSync("/tmp/yard-htmlfirst", { recursive: true });
  let found = 0;
  for (const [what, from, to] of mistakes) {
    if (!html.includes(from)) throw Error(from);
    const file = "/tmp/yard-htmlfirst/page.html";
    writeFileSync(file, html.replace(from, to));
    const problems = check(file, root + "/apps/packing/main.ts", paths);
    if (problems.length) found++;
    console.log(
      `${problems.length ? "found " : "MISSED"} ${what}: ${problems
        .map((p) => `${p.line}:${p.column} ${p.code} ${p.message}`)
        .join(" || ")
        .slice(0, 260)}`
    );
  }
  console.log(`${found} of ${mistakes.length}`);
}
