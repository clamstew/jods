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

function isDebugExpressionStatement(stmt) {
  if (!stmt || stmt.type !== "ExpressionStatement") return false;
  const expr = stmt.expression;
  return (
    isDebugCall(expr) ||
    (expr.type === "LogicalExpression" &&
      expr.operator === "&&" &&
      isDebugCall(expr.right) &&
      // Keep `f() && debug.log(...)` — stripping would drop `f()`'s side effects.
      isPureExpression(expr.left))
  );
}

function bodyOnlyDebugCalls(body) {
  if (!body) return false;
  if (body.type === "ExpressionStatement") {
    return isDebugExpressionStatement(body);
  }
  if (body.type !== "BlockStatement") return false;
  if (body.body.length === 0) return false;
  return body.body.every(isDebugExpressionStatement);
}

/**
 * Side-effect-free expressions only — safe to drop as `if` tests when the
 * body is debug-only. No calls, assignments, updates, await, or yield.
 */
function isPureExpression(node) {
  if (!node) return false;
  switch (node.type) {
    case "Identifier":
    case "Literal":
    case "ThisExpression":
      return true;
    case "TemplateLiteral":
      return (node.expressions || []).every(isPureExpression);
    case "MemberExpression":
      return (
        isPureExpression(node.object) &&
        (!node.computed || isPureExpression(node.property))
      );
    case "UnaryExpression":
      if (node.operator === "delete") return false;
      return isPureExpression(node.argument);
    case "BinaryExpression":
    case "LogicalExpression":
      return isPureExpression(node.left) && isPureExpression(node.right);
    case "ConditionalExpression":
      return (
        isPureExpression(node.test) &&
        isPureExpression(node.consequent) &&
        isPureExpression(node.alternate)
      );
    case "SequenceExpression":
      return node.expressions.every(isPureExpression);
    case "ArrayExpression":
      return (node.elements || []).every(
        (el) => el == null || isPureExpression(el)
      );
    case "ObjectExpression":
      return node.properties.every((prop) => {
        if (prop.type !== "Property" || prop.kind !== "init") return false;
        return (
          (!prop.computed || isPureExpression(prop.key)) &&
          isPureExpression(prop.value)
        );
      });
    case "ParenthesizedExpression":
      return isPureExpression(node.expression);
    default:
      return false;
  }
}

function isInStatementList(parent, parentKey) {
  if (!parent) return false;
  return (
    (parent.type === "Program" && parentKey === "body") ||
    (parent.type === "BlockStatement" && parentKey === "body") ||
    (parent.type === "SwitchCase" && parentKey === "consequent")
  );
}

function isControlBodySlot(parent, parentKey) {
  if (!parent) return false;
  if (
    parent.type === "IfStatement" &&
    (parentKey === "consequent" || parentKey === "alternate")
  ) {
    return true;
  }
  if (
    (parent.type === "ForStatement" ||
      parent.type === "ForInStatement" ||
      parent.type === "ForOfStatement" ||
      parent.type === "WhileStatement" ||
      parent.type === "DoWhileStatement" ||
      parent.type === "WithStatement" ||
      parent.type === "LabeledStatement") &&
    parentKey === "body"
  ) {
    return true;
  }
  return false;
}

/**
 * Removing a braceless inner `else` would steal an ancestor if's `else`
 * (classic dangling-else). Keep a no-op `else ;` so the outer else stays put.
 */
function danglingElseNeedsPlaceholder(parent, grandparent, grandparentKey) {
  return (
    grandparent?.type === "IfStatement" &&
    grandparentKey === "consequent" &&
    !!grandparent.alternate &&
    parent.consequent.type !== "BlockStatement"
  );
}

/**
 * Schedule a statement-node removal that preserves valid JS.
 * - Statement lists: delete outright
 * - `else` / `else if`: drop from end of consequent through alternate (incl. `else`)
 * - Braceless control-flow body: replace with `;`
 */
function scheduleStatementRemoval(
  node,
  parent,
  parentKey,
  removals,
  grandparent = null,
  grandparentKey = null
) {
  if (parent?.type === "IfStatement" && parentKey === "alternate") {
    if (danglingElseNeedsPlaceholder(parent, grandparent, grandparentKey)) {
      // Preserve `else` binding for the outer if: `else debug...` → `else ;`
      removals.push({
        start: parent.consequent.end,
        end: node.end,
        replace: " else ;",
      });
    } else {
      removals.push({ start: parent.consequent.end, end: node.end });
    }
    return;
  }

  if (isInStatementList(parent, parentKey)) {
    removals.push({ start: node.start, end: node.end });
    return;
  }

  if (isControlBodySlot(parent, parentKey)) {
    removals.push({ start: node.start, end: node.end, replace: ";" });
  }
  // Unsafe context (e.g. expression position) — leave alone
}

function rangeCovers(removals, start, end) {
  return removals.some((r) => r.start <= start && r.end >= end);
}

/** True when pass-1 removals empty this if's consequent (husk created by pass 1). */
function consequentEmptiedByRemovals(ifNode, removals) {
  const c = ifNode.consequent;
  if (c.type === "EmptyStatement") {
    return rangeCovers(removals, c.start, c.end);
  }
  if (c.type === "BlockStatement") {
    if (c.body.length === 0) return false; // already empty in source — not pass-1
    return c.body.every((stmt) => rangeCovers(removals, stmt.start, stmt.end));
  }
  // Braceless single-statement body replaced with `;` or fully removed
  return rangeCovers(removals, c.start, c.end);
}

function collectRemovals(ast) {
  const removals = [];
  /** IfStatements we fully scheduled for removal in pass 1 (skip husk re-add). */
  const fullyRemovedIfs = new Set();

  function visit(node, parent = null, parentKey = null, grandparent = null, grandparentKey = null) {
    if (!node || typeof node !== "object") return;

    // Entire `if (pure) { debug... }` / `if (pure) debug...` — drop guard too
    if (
      node.type === "IfStatement" &&
      bodyOnlyDebugCalls(node.consequent) &&
      !node.alternate &&
      isPureExpression(node.test)
    ) {
      scheduleStatementRemoval(
        node,
        parent,
        parentKey,
        removals,
        grandparent,
        grandparentKey
      );
      fullyRemovedIfs.add(node);
      return;
    }

    if (isDebugExpressionStatement(node)) {
      scheduleStatementRemoval(
        node,
        parent,
        parentKey,
        removals,
        grandparent,
        grandparentKey
      );
      return;
    }

    for (const key of Object.keys(node)) {
      if (key === "start" || key === "end" || key === "loc") continue;
      const value = node[key];
      if (Array.isArray(value)) {
        for (const child of value) visit(child, node, key, parent, parentKey);
      } else if (value && typeof value === "object" && value.type) {
        visit(value, node, key, parent, parentKey);
      }
    }
  }

  visit(ast);

  // Pass 2 (same AST + MagicString): drop empty pure if-husks created by pass 1
  function visitHusks(
    node,
    parent = null,
    parentKey = null,
    grandparent = null,
    grandparentKey = null
  ) {
    if (!node || typeof node !== "object") return;

    if (
      node.type === "IfStatement" &&
      !node.alternate &&
      !fullyRemovedIfs.has(node) &&
      isPureExpression(node.test) &&
      consequentEmptiedByRemovals(node, removals)
    ) {
      scheduleStatementRemoval(
        node,
        parent,
        parentKey,
        removals,
        grandparent,
        grandparentKey
      );
      fullyRemovedIfs.add(node);
      return;
    }

    for (const key of Object.keys(node)) {
      if (key === "start" || key === "end" || key === "loc") continue;
      const value = node[key];
      if (Array.isArray(value)) {
        for (const child of value)
          visitHusks(child, node, key, parent, parentKey);
      } else if (value && typeof value === "object" && value.type) {
        visitHusks(value, node, key, parent, parentKey);
      }
    }
  }

  // Repeat until no more husks (nested empty ifs)
  let prevCount;
  do {
    prevCount = removals.length;
    visitHusks(ast);
  } while (removals.length > prevCount);

  return removals;
}

function applyRemovals(s, removals) {
  if (removals.length === 0) return;

  // Prefer longer spans when overlapping (whole-if beats inner statement)
  const sorted = [...removals].sort(
    (a, b) => a.start - b.start || b.end - a.end
  );
  const filtered = [];
  let coverEnd = -1;
  for (const r of sorted) {
    if (r.start < coverEnd) continue;
    filtered.push(r);
    coverEnd = r.end;
  }

  filtered.sort((a, b) => b.start - a.start);
  for (const r of filtered) {
    if (r.replace !== undefined) {
      s.overwrite(r.start, r.end, r.replace);
    } else {
      s.remove(r.start, r.end);
    }
  }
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
  applyRemovals(s, removals);

  return {
    code: s.toString(),
    map: s.generateMap({ hires: true }),
  };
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
export { isDebugCall, collectRemovals, DEBUG_METHODS, isPureExpression };
