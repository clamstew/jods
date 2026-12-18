import { describe, expect, it } from "vitest";
import {
  stripDebugFromCode,
  isDebugCall,
  collectRemovals,
} from "../../../vite.strip-debug.js";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const acorn = require("acorn");

function parse(code: string) {
  return acorn.parse(code, {
    ecmaVersion: "latest",
    sourceType: "module",
    allowReturnOutsideFunction: true,
  });
}

function stripped(code: string): string {
  return stripDebugFromCode(code)?.code ?? code;
}

describe("vite.strip-debug plugin", () => {
  it("strips a plain debug.log statement and its string args", () => {
    const input = `debug.log("store", "hello unique message");\nkeep();`;
    const out = stripped(input);
    expect(out).not.toContain("hello unique message");
    expect(out).toContain("keep()");
  });

  it("strips debug.warn / debug.error / debug.configure / debug.isEnabled", () => {
    const input = `
debug.warn("stream", "warn-msg-unique");
debug.error("stream", "error-msg-unique");
debug.configure({ enabled: true });
debug.isEnabled("store");
keep();
`;
    const out = stripped(input);
    expect(out).not.toContain("warn-msg-unique");
    expect(out).not.toContain("error-msg-unique");
    expect(out).not.toContain("configure");
    expect(out).toContain("keep()");
  });

  it("strips multi-line template literal messages", () => {
    const input = `
debug.log(
  "persist",
  \`Saving data to key: \${key}
and more detail\`
);
keep();
`;
    const out = stripped(input);
    expect(out).not.toContain("Saving data to key");
    expect(out).toContain("keep()");
  });

  it("strips concatenated string messages", () => {
    const input = `
debug.warn(
  "stream",
  "Skipping browser-only source during SSR (ssrSafe). " +
    "Initialize this stream on the client (e.g. in useEffect)."
);
keep();
`;
    const out = stripped(input);
    expect(out).not.toContain("Skipping browser-only");
    expect(out).not.toContain("Initialize this stream");
    expect(out).toContain("keep()");
  });

  it("strips \`cond && debug.log(...)\` expression statements", () => {
    const input = `enabled && debug.log("store", "guarded-unique-msg");\nkeep();`;
    const out = stripped(input);
    expect(out).not.toContain("guarded-unique-msg");
    expect(out).toContain("keep()");
  });

  it("keeps \`f() && debug.log(...)\` so f()'s side effects are preserved", () => {
    const input = `f() && debug.log("store", "side-effect-guard-unique");\nkeep();`;
    const out = stripped(input);
    expect(out).toContain("f()");
    expect(out).toContain("side-effect-guard-unique");
    expect(out).toContain("keep()");
  });

  it("preserves dangling-else binding when stripping a braceless inner else", () => {
    const input = `function run(a, b) {
  let out = "none";
  if (a)
    if (b) out = "ab";
    else debug.log("store", "a-not-b");
  else out = "not-a";
  return out;
}`;
    const out = stripped(input);
    expect(out).not.toContain("a-not-b");
    // Outer else must still bind to `if (a)`, not to `if (b)`.
    const fn = new Function(`${out}; return run;`)() as (
      a: boolean,
      b: boolean
    ) => string;
    expect(fn(false, false)).toBe("not-a");
    expect(fn(false, true)).toBe("not-a");
    expect(fn(true, false)).toBe("none");
    expect(fn(true, true)).toBe("ab");
  });

  it("preserves dangling-else through else-if debug chains", () => {
    const input = `function run(a, b, c) {
  let out = "none";
  if (a)
    if (b) out = "ab";
    else if (c) debug.log("store", "c-branch");
    else debug.log("store", "fallback");
  else out = "na";
  return out;
}`;
    const out = stripped(input);
    expect(out).not.toContain("c-branch");
    expect(out).not.toContain("fallback");
    const fn = new Function(`${out}; return run;`)() as (
      a: number,
      b: number,
      c: number
    ) => string;
    expect(fn(1, 0, 0)).toBe("none");
    expect(fn(0, 0, 0)).toBe("na");
    expect(fn(1, 1, 0)).toBe("ab");
    expect(fn(1, 0, 1)).toBe("none");
  });

  it("preserves dangling-else through a labeled inner if", () => {
    const input = `function run(a, b) {
  let out = "none";
  if (a)
    label: if (b) out = "ab";
    else debug.log("store", "labeled-else");
  else out = "na";
  return out;
}`;
    const out = stripped(input);
    expect(out).not.toContain("labeled-else");
    const fn = new Function(`${out}; return run;`)() as (
      a: number,
      b: number
    ) => string;
    expect(fn(1, 0)).toBe("none");
    expect(fn(0, 0)).toBe("na");
    expect(fn(1, 1)).toBe("ab");
  });

  it("preserves dangling-else when the inner consequent is a block", () => {
    const input = `function run(a, b) {
  let out = "none";
  if (a)
    if (b) { out = "ab"; }
    else debug.log("store", "block-consequent-else");
  else out = "na";
  return out;
}`;
    const out = stripped(input);
    expect(out).not.toContain("block-consequent-else");
    const fn = new Function(`${out}; return run;`)() as (
      a: number,
      b: number
    ) => string;
    expect(fn(1, 0)).toBe("none");
    expect(fn(0, 0)).toBe("na");
    expect(fn(1, 1)).toBe("ab");
  });

  it("strips entire if (cond) { debug.log(...) } including the guard", () => {
    const input = `if (this.debugEnabled) { debug.log("history", "guarded-if-unique"); }\nkeep();`;
    const out = stripped(input);
    expect(out).not.toContain("guarded-if-unique");
    expect(out).not.toContain("debugEnabled");
    expect(out).toContain("keep()");
  });

  it("strips ns.debug.log (CJS interop shape)", () => {
    const input = `ns.debug.log("store", "ns-debug-unique");\nkeep();`;
    const out = stripped(input);
    expect(out).not.toContain("ns-debug-unique");
    expect(out).toContain("keep()");
  });

  it("does not strip aliased debug calls (plugin cannot see through aliases)", () => {
    const input = `
const d = debug;
d.log("store", "aliased-unique-msg");
keep();
`;
    const out = stripped(input);
    expect(out).toContain("aliased-unique-msg");
    expect(isDebugCall(parse(`d.log("store", "x");`).body[0].expression)).toBe(
      false
    );
  });

  it("does not strip destructured method calls", () => {
    const input = `
const { log } = debug;
log("store", "destructured-unique-msg");
keep();
`;
    const out = stripped(input);
    expect(out).toContain("destructured-unique-msg");
  });

  it("does not strip optional-chaining debug?.log (ChainExpression)", () => {
    const input = `debug?.log("store", "optional-unique-msg");\nkeep();`;
    const out = stripped(input);
    // acorn wraps optional calls in ChainExpression; plugin only matches
    // ExpressionStatement → CallExpression / LogicalExpression.
    expect(out).toContain("optional-unique-msg");
    const removals = collectRemovals(parse(input));
    expect(removals).toHaveLength(0);
  });

  it("does not strip nested/non-statement calls (args would leak)", () => {
    const input = `foo(debug.log("store", "nested-unique-msg"));\nkeep();`;
    const out = stripped(input);
    expect(out).toContain("nested-unique-msg");
  });

  it("does not strip void-wrapped calls", () => {
    const input = `void debug.log("store", "void-unique-msg");\nkeep();`;
    const out = stripped(input);
    expect(out).toContain("void-unique-msg");
  });

  it("returns null when there is nothing to strip", () => {
    expect(stripDebugFromCode("const x = 1;")).toBeNull();
  });

  it("does not corrupt string literals that look like empty if husks", () => {
    // Regression: a prior regex husk pass matched `\bif\s*\([^)]*\)\s*;`
    // inside strings. Keep the literal intact while still stripping real calls.
    const input = `
const msg = "if (ready) ; keep this text";
const msg2 = 'if (x) { } also keep';
debug.log("store", "strip-me-unique");
keep();
`;
    const out = stripped(input);
    expect(out).toContain("if (ready) ; keep this text");
    expect(out).toContain("if (x) { } also keep");
    expect(out).not.toContain("strip-me-unique");
    expect(out).toContain("keep()");
  });

  it("strips else-if debug branch to a no-op else (minifier drops it)", () => {
    const input = `
if (ready) {
  keep();
} else if (other) {
  debug.log("store", "elseif-unique");
}
done();
`;
    const out = stripped(input);
    expect(out).not.toContain("elseif-unique");
    // Alternate is replaced with `else ;` so dangling-else stays safe in all
    // nestings; empty else is dead code the minifier removes.
    expect(out).toMatch(/\belse\s*;/);
    expect(out).not.toContain("other");
    expect(out).toContain("keep()");
    expect(out).toContain("done()");
  });

  it("strips braceless if/else/for debug bodies without breaking syntax", () => {
    const input = `
if (ready) debug.log("store", "braceless-if-unique");
if (ready) keep(); else debug.log("store", "braceless-else-unique");
for (let i = 0; i < 1; i++) debug.log("store", "braceless-for-unique");
done();
`;
    const out = stripped(input);
    expect(out).not.toContain("braceless-if-unique");
    expect(out).not.toContain("braceless-else-unique");
    expect(out).not.toContain("braceless-for-unique");
    expect(out).toContain("keep()");
    expect(out).toContain("done()");
    // Pure braceless if was dropped entirely; else branch removed; for body → `;`
    expect(out).toMatch(/for\s*\([^)]*\)\s*;/);
  });

  it("preserves side-effecting if tests when body is debug-only", () => {
    const input = `
if (fn()) {
  debug.log("store", "side-effect-if-unique");
}
if (fn()) debug.log("store", "side-effect-braceless-unique");
done();
`;
    const out = stripped(input);
    expect(out).not.toContain("side-effect-if-unique");
    expect(out).not.toContain("side-effect-braceless-unique");
    // Both `fn()` calls must remain so the side effect still runs
    expect(out.match(/fn\s*\(\s*\)/g)?.length).toBe(2);
    expect(out).toContain("done()");
  });

  it("returns a sourcemap that matches the final emitted code", () => {
    const input = `if (ready) { debug.log("store", "map-unique"); }\nkeep();`;
    const result = stripDebugFromCode(input);
    expect(result).not.toBeNull();
    expect(result!.code).not.toContain("map-unique");
    expect(result!.map).toBeTruthy();
    // MagicString map is generated from the same edits as `code`
    expect(typeof result!.map.toString).toBe("function");
  });
});
