import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const pkgRoot = resolve(__dirname, "../../..");
const message = "batch() takes only a function: use batch(fn)";

describe.skipIf(!existsSync(resolve(pkgRoot, "dist/stream.js")))("jods/stream package exports", () => {
  const resolveStream = (flags: string[]) =>
    execFileSync(
      process.execPath,
      [...flags, "--input-type=module", "-e", 'console.log(import.meta.resolve("jods/stream"))'],
      { cwd: pkgRoot, encoding: "utf8" }
    ).trim();

  const callOld = (flags: string[]) =>
    execFileSync(
      process.execPath,
      [
        ...flags,
        "--input-type=module",
        "-e",
        'import { batch } from "jods/batch"; import "jods/stream"; try { batch({}, () => {}); console.log("ran"); } catch (e) { console.log(e.message); }',
      ],
      { cwd: pkgRoot, encoding: "utf8" }
    ).trim();

  it("resolves the development build under the development condition", () => {
    expect(resolveStream([])).toMatch(/\/dist\/stream\.js$/);
    expect(resolveStream(["-C", "development"])).toMatch(/\/dist\/stream\.dev\.js$/);
  });

  it("uses the development batch, which throws the function TypeError", () => {
    const streamDev = readFileSync(resolve(pkgRoot, "dist/stream.dev.js"), "utf8");
    const streamDevCjs = readFileSync(resolve(pkgRoot, "dist/stream.dev.cjs"), "utf8");
    expect(streamDev).toMatch(/from "\.\/batch\.dev\.js"/);
    expect(streamDevCjs).toMatch(/require\("\.\/batch\.dev\.cjs"\)/);
    expect(readFileSync(resolve(pkgRoot, "dist/batch.dev.js"), "utf8")).toContain(message);
    expect(callOld(["-C", "development"])).toBe(message);
  });

  it("keeps the check out of the production build", () => {
    expect(readFileSync(resolve(pkgRoot, "dist/stream.js"), "utf8")).toMatch(/from "\.\/batch\.js"/);
    expect(readFileSync(resolve(pkgRoot, "dist/stream.cjs"), "utf8")).toMatch(/require\("\.\/batch\.cjs"\)/);
    expect(readFileSync(resolve(pkgRoot, "dist/stream.js"), "utf8")).not.toContain(message);
    expect(readFileSync(resolve(pkgRoot, "dist/stream.cjs"), "utf8")).not.toContain(message);
    expect(readFileSync(resolve(pkgRoot, "dist/batch.js"), "utf8")).not.toContain(message);
    expect(callOld([])).not.toBe(message);
    expect(callOld([])).not.toBe("ran");
  });
});
