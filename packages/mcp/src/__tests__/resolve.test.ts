import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, cpSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { getJodsApi } from "../api.js";
import { resolveJods } from "../resolve.js";

const repoRoot = resolve(process.cwd(), "../..");

function packageVersion(packageRoot: string): string {
  return (JSON.parse(readFileSync(join(packageRoot, "package.json"), "utf8")) as { version: string })
    .version;
}

describe("resolveJods", () => {
  it("reads repo jods when it has entries ahead of npm, else the released one", () => {
    const resolved = resolveJods();
    expect(resolved.version).toBe(packageVersion(resolved.packageRoot));
    expect(["released", "repo"]).toContain(resolved.source);
    expect(resolved.distDir.endsWith("dist")).toBe(true);
  });

  it("reads projectDir/node_modules/jods when provided", () => {
    const projectDir = mkdtempSync(join(tmpdir(), "jods-mcp-project-"));
    const installed = join(projectDir, "node_modules", "jods");
    mkdirSync(installed, { recursive: true });
    cpSync(join(repoRoot, "package.json"), join(installed, "package.json"));
    cpSync(join(repoRoot, "dist"), join(installed, "dist"), { recursive: true });
    const resolved = resolveJods(projectDir);
    expect(resolved.source).toBe("projectDir");
    const api = getJodsApi({ projectDir, subpath: "jods", symbol: "store" });
    expect(api.exports[0]?.name).toBe("store");
  });

  it("throws when projectDir has no jods install", () => {
    const projectDir = mkdtempSync(join(tmpdir(), "jods-mcp-missing-"));
    writeFileSync(join(projectDir, "package.json"), "{}\n");
    expect(() => resolveJods(projectDir)).toThrow(/Could not find jods/);
  });
});
