// Plants one bug at a time in a copy of lib/keep.ts, and runs the random test on it: node checks/planted.mjs [rounds]
import { spawnSync } from "node:child_process"; import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"; import { join } from "node:path"; import { root } from "./lab.mjs";
const bugs = {
  "a save does not read the storage first": ["load(); // another", "// another"],
  "what this tab changed is removed too": ["(force || equal(one, before.get(id(one))))", "true"],
  "the order of the other tab is not taken": ["moved ? to : live", "live"],
  "undo does not end the typed step": ["last = null;", ";"],
  "a removed thing comes back": ["else if (!before.has(key)) next.push", "else next.push"],
  "a removed key comes back": ["else if (key in live || !(key in from)) live[key]", "else live[key]"],
  "one object in two places": ["(isObject(value) ? map(value, clone) : value)", "value"],
  "typed step is not rebased on load": ["if (step) (step[0] = now), (step[1] = snap(before));", ""],
  "typed step is not amended": ["past.at(-1)![0] = next", "0"],
  "redo goes to the old step": ["back.push([now, was])", "back.push([step[1], step[0]])"],
  "a new change keeps the redo steps": ["future.length = 0;", ""],
  "each letter is a step": ["typed && typed === last", "false"],
};
const work = "/tmp/yard-plain-planted", source = readFileSync(join(root, "lib/keep.ts"), "utf8"), fuzz = readFileSync(join(root, "checks/fuzz.mjs"), "utf8"); let found = 0;
for (const [name, [from, to]] of Object.entries(bugs)) { if (source.split(from).length !== 2) { console.log("NOT PLANTED:", name); continue; } rmSync(work, { recursive: true, force: true }); mkdirSync(work); cpSync(join(root, "lib"), join(work, "lib"), { recursive: true }); writeFileSync(join(work, "lib/keep.ts"), source.replace(from, () => to)); writeFileSync(join(work, "fuzz.mjs"), fuzz.replace(/const lib = .*/, `const lib = ${JSON.stringify(join(work, "lib"))};`));
  const run = spawnSync(process.execPath, [join(work, "fuzz.mjs"), process.argv[2] ?? "500"], { encoding: "utf8", timeout: 60000 }); const bad = run.status !== 0; found += bad; console.log(bad ? "found " : "MISSED", name, bad ? "| " + ((run.stderr.match(/Error: (.*)/) ?? [])[1] ?? run.signal ?? "").slice(0, 90) : ""); }
console.log(found, "of", Object.keys(bugs).length, "found"); rmSync(work, { recursive: true, force: true });
