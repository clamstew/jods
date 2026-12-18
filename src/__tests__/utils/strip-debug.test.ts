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
    expect(out).toContain('if (ready) ; keep this text');
    expect(out).toContain("if (x) { } also keep");
    expect(out).not.toContain("strip-me-unique");
    expect(out).toContain("keep()");
  });
});
