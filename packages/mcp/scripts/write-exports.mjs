// Writes src/exports.ts: the names that each entry of the released jods exports.
import { existsSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { readDtsExports } from "../dist/api.js";
import { SUBPATHS } from "../dist/constants.js";
import { dtsPathFor } from "../dist/resolve.js";

const jods = fileURLToPath(new URL("../node_modules/jods-latest/", import.meta.url));
const lines = SUBPATHS.map((subpath) => {
  const file = dtsPathFor({ packageRoot: jods }, subpath);
  if (!existsSync(file)) throw new Error(`${file} is missing`);
  return `  "${subpath}": "${readDtsExports(file).map(({ name }) => name).join(" ")}".split(" "),\n`;
});
writeFileSync(
  new URL("../src/exports.ts", import.meta.url),
  `/** The names in each entry of the released jods. Made by scripts/write-exports.mjs. */
export const EXPORTS: Record<string, readonly string[]> = {\n${lines.join("")}};\n`
);
