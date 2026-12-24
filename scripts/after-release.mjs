// Lists places that still name an older version of jods. Run it after a release:
//   node scripts/after-release.mjs
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

const { version } = JSON.parse(readFileSync("package.json", "utf8"));

/** [where, what it is, pattern with the version as the first group] */
const places = [
  ["docs/package.json", "the docs site runs on", /"jods": "[\^~]?([\d.]+)"/g],
  ["examples", "an example uses", /"jods": "[\^~]?([\d.]+)"/g],
  ["docs/docs", "a page loads or names", /jods@(\d+\.\d+\.\d+)/g],
  ["docs/i18n", "a page loads or names", /jods@(\d+\.\d+\.\d+)/g],
  // Two spaces: the version of jods, not of another library.
  ["bench/sizes.json", "the sizes are of", /^  "version": "([\d.]+)"/gm],
  [
    "packages/mcp/src/constants.ts",
    "the MCP server names",
    /JODS_VERSION = "([\d.]+)"/g,
  ],
  // Last, because a patch release does not need new benchmarks.
  ["docs", "the benchmarks are from", /jods `(\d+\.\d+\.\d+)`/g],
];

// A page can name an old version for a good reason, so this is a list to read, not a gate.
let found = 0;
for (const [where, what, pattern] of places) {
  const files = execFileSync("git", ["ls-files", "-z", where], {
    encoding: "utf8",
  });
  for (const file of files.split("\0")) {
    if (!/\.(md|mdx|json|ts)$/.test(file)) continue;
    const old = new Set(
      [...readFileSync(file, "utf8").matchAll(pattern)]
        .map((match) => match[1])
        .filter((v) => v !== version),
    );
    if (!old.size) continue;
    found++;
    console.log(`${file}: ${what} ${[...old].join(", ")}`);
  }
}
console.log(
  found
    ? `\n${found} files name an older version than ${version}. See "After a release" in AGENTS.md.`
    : `Everything names ${version}.`,
);
