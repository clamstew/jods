// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import {
  ENTRY_FILES,
  LLMS_EXPORT_EXCLUSIONS,
  buildPublicApiRootContent,
  llmsExportProblems,
} from "../../../docs/scripts/public-api-summary";

const root = join(__dirname, "../../..");
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as {
  exports: Record<string, unknown>;
};

const importPath = (exportKey: string) =>
  exportKey === "." ? "jods" : `jods/${exportKey.slice(2)}`;

it("the generated public API lists every package export", () => {
  const text = buildPublicApiRootContent();
  const missing = Object.keys(pkg.exports)
    .filter((key) => !LLMS_EXPORT_EXCLUSIONS.includes(key))
    .filter((key) => !text.includes(`- \`${importPath(key)}\`:`));
  expect(missing).toEqual([]);
  expect(text).not.toContain("`jods/persist`");
});

it("fails when an export is named only in a comment", () => {
  const entryFiles = { ...ENTRY_FILES };
  delete entryFiles["./react"];
  const problems = llmsExportProblems(Object.keys(pkg.exports), entryFiles);
  expect(problems).toContain("./react: no source entry");
  expect(() => {
    if (problems.length) throw new Error(problems.join("\n"));
  }).toThrow("./react: no source entry");
});

it("fails when an export points at a missing file", () => {
  const problems = llmsExportProblems(Object.keys(pkg.exports), {
    ...ENTRY_FILES,
    "./react": "does-not-exist.ts",
  });
  expect(problems).toContain("./react: missing does-not-exist.ts");
});
