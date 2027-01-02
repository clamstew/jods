// Writes SUBPATHS and SUBPATH_JS in src/constants.ts from the root package.json exports.
// Keeps the current SUBPATHS order, drops entries that are gone, and adds new ones at the end.
import { readFileSync, writeFileSync } from "node:fs";

const pkg = JSON.parse(
  readFileSync(new URL("../../../package.json", import.meta.url), "utf8")
);
const exportsMap = pkg.exports ?? {};
const wanted = Object.keys(exportsMap)
  .filter((key) => key !== "./package.json")
  .map((key) => (key === "." ? "jods" : `jods/${key.slice(2)}`));

function jsPath(exportKey) {
  const value = exportsMap[exportKey];
  const pick = (node) => {
    if (typeof node === "string") return node.replace(/^\.\//, "");
    if (node && typeof node === "object") {
      return pick(node.default ?? node.import ?? node.require);
    }
    return null;
  };
  const file = pick(value);
  if (!file) throw new Error(`No JavaScript path for export ${exportKey}`);
  return file;
}

const path = new URL("../src/constants.ts", import.meta.url);
let text = readFileSync(path, "utf8");
const block = text.match(/export const SUBPATHS = \[([\s\S]*?)\] as const;/);
if (!block) throw new Error("No SUBPATHS block found in src/constants.ts");
const current = [...block[1].matchAll(/"([^"]+)"/g)].map((match) => match[1]);
const subpaths = [
  ...current.filter((name) => wanted.includes(name)),
  ...wanted.filter((name) => !current.includes(name)),
];

const subpathsBlock = `export const SUBPATHS = [\n${subpaths
  .map((name) => `  "${name}",`)
  .join("\n")}\n] as const;`;
text = text.replace(/export const SUBPATHS = \[[\s\S]*?\] as const;/, subpathsBlock);

const jsEntries = subpaths.map((name) => {
  const key = name === "jods" ? "." : `.${name.slice(4)}`;
  const label = name === "jods" ? "jods" : JSON.stringify(name);
  return `  ${label}: ${JSON.stringify(jsPath(key))},`;
});
const jsBlock = `export const SUBPATH_JS: Record<JodsSubpath, string> = {\n${jsEntries.join("\n")}\n};`;
if (!/export const SUBPATH_JS: Record<JodsSubpath, string> = \{[\s\S]*?\};/.test(text)) {
  throw new Error("No SUBPATH_JS block found in src/constants.ts");
}
text = text.replace(
  /export const SUBPATH_JS: Record<JodsSubpath, string> = \{[\s\S]*?\};/,
  jsBlock
);

writeFileSync(path, text);
