// node cases/open.mjs <number, for example 05>: makes the old and the new app of a case, and prints the two folders
import { execFileSync } from "node:child_process"; import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from "node:fs"; import { join } from "node:path"; import { root, work } from "../mutants.mjs";
export const cases = JSON.parse(readFileSync(join(import.meta.dirname, "cases.json"), "utf8"));
export function open(id) {
  const c = cases.find((x) => x.case === id), to = join(work, "cases", id), all = ["old", "new"].map((v) => join(to, v)); rmSync(to, { recursive: true, force: true });
  for (const dir of all) { mkdirSync(dir, { recursive: true }); for (const from of [join(root, "bench/agents/templates/shared/src"), join(root, "bench/agents/solutions/jods", c.app)]) if (existsSync(from)) cpSync(from, dir, { recursive: true }); }
  execFileSync("git", ["apply", "--unsafe-paths", `--directory=${all[1]}`, join(import.meta.dirname, id + ".patch")], { cwd: "/" }); return all;
}
if (process.argv[1]?.endsWith("open.mjs")) console.log(open(process.argv[2]).join("\n"));
