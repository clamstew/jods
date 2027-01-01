// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

const root = join(__dirname, "../../..");
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as {
  exports: Record<string, unknown>;
};
const summary = readFileSync(join(root, "docs/scripts/public-api-summary.ts"), "utf8");

it("the llms.txt generator maps every public export", () => {
  const missing = Object.keys(pkg.exports).filter((key) => !summary.includes(`"${key}":`));
  expect(missing, "add the entry to ENTRY_FILES in docs/scripts/public-api-summary.ts").toEqual([]);
});

it("the llms.txt generator does not name removed 6.x entries", () => {
  for (const gone of [
    "./persist",
    "./persist/local",
    "./persist/session",
    "./persist/indexeddb",
    "./persist/adapters",
    "./persist/filter",
    "./sync",
    "./sync/protect",
    "./remix",
    "./react-router",
  ]) {
    expect(summary, gone).not.toContain(`"${gone}":`);
  }
});
