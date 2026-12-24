import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const pages = [
  "docs/docs",
  "docs/i18n/es/docusaurus-plugin-content-docs/current",
  "docs/i18n/fr/docusaurus-plugin-content-docs/current",
].map((dir) => `${dir}/tutorials/quickstart.md`);

// The reader copies the page, the page runs its own copy, and the example app is a third one.
it.each(["stores/acorns.ts", "components/acorn-counter.ts"])("the quickstart shows and runs the same %s", (file) => {
  const code = readFileSync(`examples/tutorials/acorn-counter/src/${file}`, "utf8");
  expect(readFileSync(`docs/src/components/AcornJar/${file}`, "utf8")).toBe(code);
  for (const page of pages) expect(readFileSync(page, "utf8")).toContain(code);
});
