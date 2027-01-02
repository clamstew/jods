import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const pkgRoot = resolve(__dirname, "../../..");
const message = "batch() takes only a function: use batch(fn)";

describe.skipIf(!existsSync(resolve(pkgRoot, "dist/batch.js")))("jods/batch package exports", () => {
  const resolveBatch = (flags: string[]) =>
    execFileSync(
      process.execPath,
      [...flags, "--input-type=module", "-e", 'console.log(import.meta.resolve("jods/batch"))'],
      { cwd: pkgRoot, encoding: "utf8" }
    ).trim();

  const callOld = (flags: string[]) =>
    execFileSync(
      process.execPath,
      [
        ...flags,
        "--input-type=module",
        "-e",
        'import { batch } from "jods/batch"; try { batch({}, () => {}); console.log("ran"); } catch (e) { console.log(e.message); }',
      ],
      { cwd: pkgRoot, encoding: "utf8" }
    ).trim();

  it("resolves the development build under the development condition", () => {
    expect(resolveBatch([])).toMatch(/\/dist\/batch\.js$/);
    expect(resolveBatch(["-C", "development"])).toMatch(/\/dist\/batch\.dev\.js$/);
  });

  it("throws the function TypeError in the development build", () => {
    expect(callOld(["-C", "development"])).toBe(message);
    expect(readFileSync(resolve(pkgRoot, "dist/batch.dev.js"), "utf8")).toContain(message);
    expect(readFileSync(resolve(pkgRoot, "dist/batch.dev.cjs"), "utf8")).toContain(message);
    expect(readFileSync(resolve(pkgRoot, "dist/batch.dev.js"), "utf8")).toMatch(/from "\.\/engine\.js"/);
  });

  it("keeps the check out of the production build", () => {
    expect(readFileSync(resolve(pkgRoot, "dist/batch.js"), "utf8")).not.toContain(message);
    expect(readFileSync(resolve(pkgRoot, "dist/batch.cjs"), "utf8")).not.toContain(message);
    expect(callOld([])).not.toBe(message);
    expect(callOld([])).not.toBe("ran");
  });
});
