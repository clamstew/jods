/**
 * Build-only Rollup plugin: drop `debug.log/warn/error/configure/isEnabled(...)`
 * call sites (and their args) from published output in one place.
 *
 * Why not terser `pure_funcs` / esbuild `pure` alone?
 * - Vite's terser plugin returns early for ESM when `build.lib` is set, so
 *   `pure_funcs` never runs on `dist/*.js`.
 * - esbuild `pure: ['debug.log']` fails once minify renames `debug` → `k`
 *   (`k.log(...)` no longer matches).
 *
 * We strip in `renderChunk` (bundled JS, before minify) so TypeScript is already
 * gone and the binding is still named `debug` (or `ns.debug` for CJS interop).
 * Vitest/dev are unaffected (`apply: 'build'`).
 */
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const acorn = require("acorn");
const MagicString = require("magic-string");

const DEBUG_METHODS = new Set([
  "log",
  "warn",
  "error",
  "configure",
  "isEnabled",
]);

function isDebugCall(node) {
  if (node.type !== "CallExpression") return false;
  const callee = node.callee;
  if (callee.type !== "MemberExpression" || callee.computed) return false;
  if (
    callee.property.type !== "Identifier" ||
    !DEBUG_METHODS.has(callee.property.name)
  ) {
    return false;
  }

  // debug.log(...)
  if (callee.object.type === "Identifier" && callee.object.name === "debug") {
    return true;
  }

  // ns.debug.log(...) — CJS interop / namespace imports after bundling
  if (
    callee.object.type === "MemberExpression" &&
    !callee.object.computed &&
    callee.object.property.type === "Identifier" &&
    callee.object.property.name === "debug"
  ) {
    return true;
  }

  return false;
}

function bodyOnlyDebugCalls(body) {
  if (!body) return false;
  if (body.type === "ExpressionStatement") {
    return (
      isDebugCall(body.expression) ||
      (body.expression.type === "LogicalExpression" &&
        body.expression.operator === "&&" &&
        isDebugCall(body.expression.right))
    );
  }
  if (body.type !== "BlockStatement") return false;
  if (body.body.length === 0) return false;
  return body.body.every(
    (stmt) =>
      stmt.type === "ExpressionStatement" &&
      (isDebugCall(stmt.expression) ||
        (stmt.expression.type === "LogicalExpression" &&
          stmt.expression.operator === "&&" &&
          isDebugCall(stmt.expression.right)))
  );
}

function collectRemovals(ast) {
  const removals = [];

  function visit(node) {
    if (!node || typeof node !== "object") return;

    // Entire `if (cond) { debug.log(...) }` — drop the guard too
    if (node.type === "IfStatement" && bodyOnlyDebugCalls(node.consequent) && !node.alternate) {
      removals.push(node);
      return;
    }

    if (node.type === "ExpressionStatement" && isDebugCall(node.expression)) {
      removals.push(node);
      return;
    }

    // `cond && debug.log(...)` (or `cond && ns.debug.log(...)`) as a statement
    if (
      node.type === "ExpressionStatement" &&
      node.expression.type === "LogicalExpression" &&
      node.expression.operator === "&&" &&
      isDebugCall(node.expression.right)
    ) {
      removals.push(node);
      return;
    }

    for (const key of Object.keys(node)) {
      if (key === "start" || key === "end" || key === "loc") continue;
      const value = node[key];
      if (Array.isArray(value)) {
        for (const child of value) visit(child);
      } else if (value && typeof value === "object" && value.type) {
        visit(value);
      }
    }
  }

  visit(ast);
  return removals;
}

/**
 * Strip matching debug.* call statements from a JS string.
 * Returns null when nothing changed (same contract as renderChunk).
 * Exported for unit tests.
 */
export function stripDebugFromCode(code) {
  if (
    !/\bdebug\s*\.\s*(log|warn|error|configure|isEnabled)\s*\(/.test(code)
  ) {
    return null;
  }

  let ast;
  try {
    ast = acorn.parse(code, {
      ecmaVersion: "latest",
      sourceType: "module",
      allowReturnOutsideFunction: true,
    });
  } catch {
    return null;
  }

  const removals = collectRemovals(ast);
  if (removals.length === 0) return null;

  const s = new MagicString(code);
  // Remove from the end so earlier offsets stay valid
  removals.sort((a, b) => b.start - a.start);
  for (const node of removals) {
    s.remove(node.start, node.end);
  }

  // Second pass (AST, not regex): drop empty `if (...) ;` / `if (...) {}`
  // husks left when the only statement inside was a stripped debug.* call.
  // Regex husk cleanup is unsafe — it can match inside string literals.
  let next = s.toString();
  next = removeEmptyIfHusks(next) ?? next;

  return {
    code: next,
    map: s.generateMap({ hires: true }),
  };
}

/** True when consequent is `;` or `{ }` (optionally with empty statements). */
function isEmptyConsequent(consequent) {
  if (!consequent) return false;
  if (consequent.type === "EmptyStatement") return true;
  if (consequent.type !== "BlockStatement") return false;
  return consequent.body.every((stmt) => stmt.type === "EmptyStatement");
}

/**
 * Remove empty if-husks via AST so string literals are never touched.
 * Returns null when nothing changed.
 */
function removeEmptyIfHusks(code) {
  let ast;
  try {
    ast = acorn.parse(code, {
      ecmaVersion: "latest",
      sourceType: "module",
      allowReturnOutsideFunction: true,
    });
  } catch {
    return null;
  }

  const husks = [];
  function visit(node) {
    if (!node || typeof node !== "object") return;
    if (
      node.type === "IfStatement" &&
      !node.alternate &&
      isEmptyConsequent(node.consequent)
    ) {
      husks.push(node);
      return;
    }
    for (const key of Object.keys(node)) {
      if (key === "start" || key === "end" || key === "loc") continue;
      const value = node[key];
      if (Array.isArray(value)) {
        for (const child of value) visit(child);
      } else if (value && typeof value === "object" && value.type) {
        visit(value);
      }
    }
  }
  visit(ast);
  if (husks.length === 0) return null;

  const s = new MagicString(code);
  husks.sort((a, b) => b.start - a.start);
  for (const node of husks) {
    s.remove(node.start, node.end);
  }
  return s.toString();
}

export function stripDebugCalls() {
  return {
    name: "strip-jods-debug-calls",
    apply: "build",
    renderChunk(code) {
      return stripDebugFromCode(code);
    },
  };
}

/** @internal Exported for unit tests */
export { isDebugCall, collectRemovals, DEBUG_METHODS };
