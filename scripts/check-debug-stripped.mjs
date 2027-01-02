#!/usr/bin/env node
/**
 * Post-build guard: fail if production dist/ still contains debug message
 * strings (or leftover debug-module / debug.* call references).
 *
 * Strategy:
 * 1. Walk src/ (excluding tests) with the TypeScript compiler API.
 * 2. Collect every string literal / template quasi passed as the *message*
 *    argument to debug.log / debug.warn / debug.error.
 * 3. Allow-list string literals passed to `new Error(...)` so legitimate
 *    runtime errors are not treated as leaks.
 * 4. Scan every published .js / .cjs file under dist/ (export entries and
 *    shared chunks). Sourcemaps intentionally contain original source and
 *    are excluded.
 */
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join, relative, extname } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const srcRoot = join(root, "src");
const distRoot = join(root, "dist");

const DEBUG_MESSAGE_METHODS = new Set(["log", "warn", "error"]);
const CONSOLE_METHODS = new Set(["log", "warn", "error", "info", "debug"]);
/** Skip tiny template separators like `": "` that are not distinctive. */
const MIN_MESSAGE_LEN = 8;
const MIN_TEMPLATE_PART_LEN = 16;
/**
 * Raw substring matches are only used for long fingerprints, shorter ones
 * must appear as their own JS string literal (avoids ` computed properties:`
 * matching inside `Error recomputing computed properties:`).
 */
const MIN_RAW_SUBSTRING_LEN = 40;

const DEBUG_CALL_LEAK =
  /\bdebug\s*\.\s*(log|warn|error|configure|isEnabled)\s*\(/;
const DEBUG_MODULE_LEAK = /\[jods:|utils\/debug|createDebug\b/;

function walkFiles(dir, exts, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (
        entry.name === "node_modules" ||
        entry.name === "dist" ||
        entry.name === "__tests__" ||
        entry.name === "test"
      ) {
        continue;
      }
      walkFiles(full, exts, out);
      continue;
    }
    if (exts.has(extname(entry.name))) out.push(full);
  }
  return out;
}

function collectStringParts(expr, into, { minLen }) {
  if (!expr) return;

  if (ts.isStringLiteral(expr) || ts.isNoSubstitutionTemplateLiteral(expr)) {
    if (expr.text.length >= minLen) into.add(expr.text);
    return;
  }

  if (ts.isTemplateExpression(expr)) {
    const quasis = [
      expr.head,
      ...expr.templateSpans.map((span) => span.literal),
    ];
    for (const quasi of quasis) {
      if (quasi.text && quasi.text.length >= MIN_TEMPLATE_PART_LEN) {
        into.add(quasi.text);
      }
    }
    return;
  }

  if (
    ts.isBinaryExpression(expr) &&
    expr.operatorToken.kind === ts.SyntaxKind.PlusToken
  ) {
    collectStringParts(expr.left, into, { minLen });
    collectStringParts(expr.right, into, { minLen });
    return;
  }

  if (ts.isParenthesizedExpression(expr)) {
    collectStringParts(expr.expression, into, { minLen });
  }
}

function isDebugMemberCallee(expr) {
  if (!ts.isPropertyAccessExpression(expr) && !ts.isPropertyAccessChain(expr)) {
    return false;
  }
  if (!DEBUG_MESSAGE_METHODS.has(expr.name.text)) return false;

  // debug.log / debug?.log
  if (ts.isIdentifier(expr.expression) && expr.expression.text === "debug") {
    return true;
  }

  // ns.debug.log
  if (
    (ts.isPropertyAccessExpression(expr.expression) ||
      ts.isPropertyAccessChain(expr.expression)) &&
    expr.expression.name.text === "debug"
  ) {
    return true;
  }

  return false;
}

function isConsoleCallee(expr) {
  return (
    (ts.isPropertyAccessExpression(expr) || ts.isPropertyAccessChain(expr)) &&
    ts.isIdentifier(expr.expression) &&
    expr.expression.text === "console" &&
    CONSOLE_METHODS.has(expr.name.text)
  );
}

function visitSourceFile(sourceFile, debugMessages, allowList) {
  function visit(node) {
    if (ts.isCallExpression(node)) {
      const callee = node.expression;

      if (isDebugMemberCallee(callee) && node.arguments.length >= 2) {
        // message is the 2nd argument (after category)
        collectStringParts(node.arguments[1], debugMessages, {
          minLen: MIN_MESSAGE_LEN,
        });
      }

      if (isConsoleCallee(callee)) {
        for (const arg of node.arguments) {
          collectStringParts(arg, allowList, { minLen: 1 });
        }
      }
    }

    if (ts.isNewExpression(node)) {
      const expr = node.expression;
      if (
        ts.isIdentifier(expr) &&
        expr.text === "Error" &&
        node.arguments &&
        node.arguments.length >= 1
      ) {
        collectStringParts(node.arguments[0], allowList, { minLen: 1 });
      }
    }

    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
}

function extractFromSrc() {
  const files = walkFiles(srcRoot, new Set([".ts", ".tsx"]));
  const debugMessages = new Set();
  const allowList = new Set();

  for (const file of files) {
    // Skip test/helpers under nested folders named *test*
    const rel = relative(srcRoot, file);
    if (
      rel.includes("__tests__") ||
      rel.includes(".test.") ||
      rel.includes(".spec.") ||
      rel.startsWith("test/")
    ) {
      continue;
    }

    const text = readFileSync(file, "utf8");
    const sourceFile = ts.createSourceFile(
      file,
      text,
      ts.ScriptTarget.Latest,
      true,
      file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS
    );
    visitSourceFile(sourceFile, debugMessages, allowList);
  }

  return { debugMessages, allowList };
}

/** True when `msg` appears as its own JS string literal in `code`. */
function appearsAsOwnStringLiteral(code, msg) {
  const asJson = JSON.stringify(msg);
  if (code.includes(asJson)) return true;

  // Single-quoted form (less common after Vite, but cheap to check)
  const asSingle = `'${msg
    .replace(/\\/g, "\\\\")
    .replace(/'/g, "\\'")
    .replace(/\n/g, "\\n")
    .replace(/\r/g, "\\r")}'`;
  return code.includes(asSingle);
}

function messageLeaksInCode(code, msg) {
  if (appearsAsOwnStringLiteral(code, msg)) return true;
  // Long fingerprints: also catch leftover template literals where the quasi
  // is not a separate "..." string (e.g. `prefix ${x} long distinctive suffix`).
  if (msg.length >= MIN_RAW_SUBSTRING_LEN && code.includes(msg)) return true;
  return false;
}

function getExportEntryBasenames() {
  const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  const basenames = new Set();

  function addPath(value) {
    if (typeof value === "string") {
      if (value.endsWith(".js") || value.endsWith(".cjs")) {
        basenames.add(value.replace(/^\.\//, ""));
      }
      return;
    }
    if (value && typeof value === "object") {
      for (const child of Object.values(value)) addPath(child);
    }
  }

  addPath(pkg.exports);
  addPath(pkg.main);
  addPath(pkg.module);
  return basenames;
}

function listDistJsFiles() {
  if (!existsSync(distRoot)) {
    throw new Error(
      `dist/ not found at ${distRoot}. Run \`pnpm build\` before check:debug-stripped.`
    );
  }
  return walkFiles(distRoot, new Set([".js", ".cjs"]));
}

const DEV_ELEMENT_FILES = new Set([
  "dist/element.dev.js",
  "dist/element.dev.cjs",
]);
/** Entries with hints, and what they share. Their texts must not be in any published build. */
const DEV_FILE = /^dist\/[\w-]+\.dev[\w-]*\.c?js$/;
const LOADS_DEV_FILE = /["']\.\/[\w.-]+\.dev[\w.-]*["']/;
const HINT_PREFIX = /\[jods\] |\[jods\/element\] </;
/** What is thrown, or said by console.error(), is no hint: a published app has to say it too. */
const REAL_ERROR = /\b(console\.error|Error)\(\s*["'`]\[jods\] /g;
const FREEZE_WARN = "shared mutable default";

function isDevElementFile(rel) {
  return DEV_ELEMENT_FILES.has(rel.replace(/\\/g, "/"));
}

function main() {
  const { debugMessages, allowList } = extractFromSrc();
  const forbidden = [...debugMessages].filter((msg) => !allowList.has(msg));

  const exportEntries = getExportEntryBasenames();
  const distFiles = listDistJsFiles();

  // Ensure every package.json export JS entry exists (catches missing builds).
  const missingEntries = [...exportEntries].filter(
    (entry) => !existsSync(join(root, entry))
  );
  if (missingEntries.length > 0) {
    console.error(
      "check-debug-stripped: missing export entry files:\n" +
        missingEntries.map((e) => `  - ${e}`).join("\n")
    );
    process.exit(1);
  }

  const leaks = [];

  for (const file of distFiles) {
    const code = readFileSync(file, "utf8");
    const rel = relative(root, file);

    // Development element builds keep the static-props freeze and warning.
    if (isDevElementFile(rel) || DEV_FILE.test(rel.replace(/\\/g, "/"))) continue;

    if (LOADS_DEV_FILE.test(code)) {
      leaks.push({
        file: rel,
        kind: "dev-file",
        detail: "a published build loads a development build",
      });
    }

    if (HINT_PREFIX.test(code.replace(REAL_ERROR, ""))) {
      leaks.push({
        file: rel,
        kind: "dev-hint",
        detail: "a development hint is in a published build",
      });
    }

    if (DEBUG_CALL_LEAK.test(code)) {
      leaks.push({
        file: rel,
        kind: "debug-call",
        detail: "unstripped debug.*(…) call pattern",
      });
    }

    if (DEBUG_MODULE_LEAK.test(code)) {
      const match = code.match(DEBUG_MODULE_LEAK);
      leaks.push({
        file: rel,
        kind: "debug-module",
        detail: `matched ${match?.[0] ?? "debug-module pattern"}`,
      });
    }

    for (const msg of forbidden) {
      if (messageLeaksInCode(code, msg)) {
        leaks.push({
          file: rel,
          kind: "message",
          detail: JSON.stringify(msg),
        });
      }
    }
  }

  const prodElement = ["dist/element.js", "dist/element.cjs"];
  for (const rel of prodElement) {
    const abs = join(root, rel);
    if (!existsSync(abs)) continue;
    const code = readFileSync(abs, "utf8");
    if (code.includes(FREEZE_WARN) || code.includes("Object.freeze")) {
      leaks.push({
        file: rel,
        kind: "dev-freeze",
        detail: "production element build still contains the dev freeze/warning",
      });
    }
  }

  for (const rel of DEV_ELEMENT_FILES) {
    const abs = join(root, rel);
    if (!existsSync(abs)) {
      leaks.push({
        file: rel,
        kind: "dev-freeze",
        detail: "missing development element build",
      });
      continue;
    }
    const code = readFileSync(abs, "utf8");
    if (!code.includes(FREEZE_WARN)) {
      leaks.push({
        file: rel,
        kind: "dev-freeze",
        detail: "development element build is missing the freeze warning",
      });
    }
  }

  if (leaks.length > 0) {
    console.error(
      `check-debug-stripped: found ${leaks.length} debug leak(s) in dist/:\n`
    );
    for (const leak of leaks) {
      console.error(`  [${leak.kind}] ${leak.file}: ${leak.detail}`);
    }
    console.error(
      "\nThese strings should have been removed by vite.strip-debug.js.\n" +
        "Avoid aliasing/destructuring debug or using debug?. See eslint no-restricted-syntax."
    );
    process.exit(1);
  }

  console.log(
    `check-debug-stripped: ok. Scanned ${distFiles.length} dist files against ${forbidden.length} debug message fingerprints` +
      ` (${allowList.size} Error/console strings allow-listed; ${exportEntries.size} package exports verified).`
  );
}

main();
