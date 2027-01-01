import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { JODS_VERSION, SUBPATHS } from "../constants.js";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "../../../..");
const pkg = JSON.parse(readFileSync(join(repoRoot, "package.json"), "utf8")) as {
  version: string;
  exports: Record<string, unknown>;
};

function subpathsFromExports(exportsMap: Record<string, unknown>): string[] {
  return Object.keys(exportsMap)
    .filter((key) => key !== "./package.json")
    .map((key) => (key === "." ? "jods" : `jods/${key.slice(2)}`))
    .sort();
}

describe("package parity", () => {
  it("lists the same entries as package.json exports", () => {
    // persist is still in package.json until that entry is removed from the build.
    expect([...SUBPATHS].sort()).toEqual(subpathsFromExports(pkg.exports).filter((name) => name !== "jods/persist"));
  });

  it("matches the version in the root package.json", () => {
    expect(JODS_VERSION).toBe(pkg.version);
  });

  it("pins jods-latest to the installed released package", () => {
    const latest = JSON.parse(
      readFileSync(join(repoRoot, "packages/mcp/node_modules/jods-latest/package.json"), "utf8")
    ) as { version: string };
    const pinned = JSON.parse(
      readFileSync(join(repoRoot, "packages/mcp/package.json"), "utf8")
    ) as { devDependencies: { "jods-latest": string } };
    expect(pinned.devDependencies["jods-latest"]).toBe(`npm:jods@${latest.version}`);
  });
});
