// Which lines of the new version are changed, and in which counted place each of them is.
import { execFileSync } from "node:child_process"; import { existsSync, readFileSync, readdirSync } from "node:fs"; import { join } from "node:path";
/** The source files of an app */
export const files = (dir) => readdirSync(dir).filter((f) => /\.[jt]sx?$/.test(f) && !f.endsWith(".d.ts"));
/** places: what `cover.mjs` counts in the new version. Gives [{ file, line, text, place }] without comments, types and imports */
export function changes(a, b, places) {
  const out = [];
  for (const file of files(b)) {
    let parts = [[1, 1e9]]; if (existsSync(join(a, file))) { let d = ""; try { execFileSync("diff", ["-U0", join(a, file), join(b, file)]); } catch (e) { d = String(e.stdout); } parts = [...d.matchAll(/^@@ .*\+(\d+)(?:,(\d+))? @@/gm)].map(([, x, n = 1]) => [+x, +x + +n - 1]); }
    let begin = 0; readFileSync(join(b, file), "utf8").split("\n").forEach((text, i) => {
      const at = begin + Math.max(0, text.search(/\S/)), line = i + 1; begin += text.length + 1;
      if (!/\w/.test(text) || /^\s*(\/\/|\*|\/\*|import |export type |type )/.test(text) || !parts.some(([x, y]) => line >= x && line <= y)) return;
      const inside = places.map((p, n) => [p, n]).filter(([p]) => p[0] === file && p[2] <= at && p[3] > at).sort(([x], [y]) => x[3] - x[2] - (y[3] - y[2]))[0]; if (inside) out.push({ file, line, text: text.trim(), place: inside[1] });
    });
  }
  return out;
}
