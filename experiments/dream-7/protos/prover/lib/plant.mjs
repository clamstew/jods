// Copies one app of a prototype to a folder, with edits. An edit that does not fit is an error.
import { cpSync, readFileSync, rmSync, writeFileSync } from "node:fs"; import { join } from "node:path";
export function plant(from, to, edits = []) {
  rmSync(to, { recursive: true, force: true }); cpSync(from, to, { recursive: true });
  for (const [file, before, after] of edits) {
    const f = join(to, file), t = readFileSync(f, "utf8"), n = t.split(before).length - 1;
    if (n !== 1) throw Error(`${file}: "${before.slice(0, 50)}" is there ${n} times`);
    writeFileSync(f, t.replace(before, () => after));
  }
}
