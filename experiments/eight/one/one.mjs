// Makes a package with one import and one page of types from a packed jods:
//   node experiments/eight/one/one.mjs <folder of the unpacked package>
// "jods" has everything for a page then. `jods.d.ts` next to this file is what people and agents read.
import { copyFileSync, mkdirSync, readFileSync, readdirSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url)), to = process.argv[2], dist = join(to, "dist");
if (!to) throw new Error("Which folder?");
mkdirSync(join(to, "inside"));
for (const file of readdirSync(dist)) {
  if (file.endsWith(".d.ts") && /^(index|element|html)\./.test(file)) renameSync(join(dist, file), join(to, "inside", file));
  else if (/\.d\.c?ts$|\.map$/.test(file)) unlinkSync(join(dist, file));
}
const inside = join(to, "inside", "index.d.ts");
writeFileSync(inside, readFileSync(inside, "utf8").replace("export {};", 'export type { HtmlValue, HtmlResult } from "./html.js";\nexport {};'));
for (const dev of ["", ".dev"])
  writeFileSync(
    join(dist, `jods${dev}.js`),
    `export * from "./web${dev}.js";\nexport { persist, sync } from "./live${dev}.js";\nexport { history } from "./history${dev}.js";\nexport { ask, action, AskError } from "./ask.js";\n`
  );
copyFileSync(join(here, "jods.d.ts"), join(to, "jods.d.ts"));
for (const file of ["AGENTS.d.ts", "USAGE.md", "README.md", "CHANGELOG.md"]) try { unlinkSync(join(to, file)); } catch {}
const old = JSON.parse(readFileSync(join(to, "package.json"), "utf8"));
writeFileSync(
  join(to, "package.json"),
  JSON.stringify(
    {
      name: "jods",
      version: old.version,
      "//": "jods.d.ts is the only page to read: everything is imported from \"jods\", and it has an example for each.",
      type: "module",
      types: "./jods.d.ts",
      exports: { types: "./jods.d.ts", development: "./dist/jods.dev.js", default: "./dist/jods.js" },
      sideEffects: false,
      license: old.license,
    },
    null,
    2
  ) + "\n"
);
console.log(`${to}: one import, ${readFileSync(join(to, "jods.d.ts")).length} characters to read`);
