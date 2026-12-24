// After a release of jods is on npm: node scripts/use-release.mjs
// The server then answers for that version, and its tests run with it.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
const { version } = JSON.parse(readFileSync(new URL("../../package.json", root), "utf8"));

for (const [file, pattern] of [
  ["src/constants.ts", /(JODS_VERSION = ")[^"]+/],
  ["package.json", /("jods-latest": "npm:jods@)[^"]+/],
]) {
  const path = new URL(file, root);
  const text = readFileSync(path, "utf8");
  if (!pattern.test(text)) throw new Error(`No version found in ${file}`);
  writeFileSync(path, text.replace(pattern, `$1${version}`));
}
execFileSync("pnpm", ["install", "--no-frozen-lockfile"], { cwd: root, stdio: "inherit" });
for (const args of [["pnpm", "build"], ["node", "scripts/write-exports.mjs"]]) {
  execFileSync(args[0], args.slice(1), { cwd: root, stdio: "inherit" });
}
console.log(`The server names jods ${version}. Now: pnpm build && pnpm test`);
