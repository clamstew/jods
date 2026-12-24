#!/usr/bin/env node
/**
 * Rewrite generated dist declaration files so TypeScript
 * `moduleResolution: "node16"` / `"nodenext"` can resolve them.
 *
 * tsc emits the same extensionless relative specifiers used in `src/`
 * (`from "./core"`, `from "./types"`). Node16/nodenext require explicit
 * extensions, and directory specifiers must point at the index file.
 *
 * ESM `.d.ts` files get `.js` (maps to `.d.ts`). Matching `.d.cts` copies
 * get `.cjs` (maps to `.d.cts`) so CJS `require` consumers do not load ESM
 * declarations from this `"type": "module"` package.
 *
 * Runtime .js / .cjs output is left unchanged.
 */
import {
  existsSync,
  readdirSync,
  readFileSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");

const HAS_EXT = /\.(?:js|cjs|mjs|json)$/;

function walk(dir, acc = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, acc);
    else acc.push(path);
  }
  return acc;
}

function resolveRelativeSpecifier(fromFile, spec, ext) {
  if (!spec.startsWith(".")) return spec;
  if (HAS_EXT.test(spec)) {
    if (ext === ".cjs" && spec.endsWith(".js")) {
      return spec.slice(0, -3) + ".cjs";
    }
    return spec;
  }

  const base = resolve(dirname(fromFile), spec);
  if (existsSync(`${base}.d.ts`)) return `${spec}${ext}`;
  if (existsSync(join(base, "index.d.ts"))) {
    return `${spec.replace(/\/$/, "")}/index${ext}`;
  }

  throw new Error(
    `[fix-dts-extensions] cannot resolve '${spec}' from ${fromFile}`
  );
}

function collectSpecifierNodes(sourceFile) {
  const nodes = [];

  function visit(node) {
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      nodes.push({ kind: "decl", node, specifier: node.moduleSpecifier });
    } else if (
      ts.isImportTypeNode(node) &&
      ts.isLiteralTypeNode(node.argument) &&
      ts.isStringLiteral(node.argument.literal)
    ) {
      nodes.push({ kind: "importType", node, specifier: node.argument.literal });
    } else if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword &&
      node.arguments.length === 1 &&
      ts.isStringLiteral(node.arguments[0])
    ) {
      nodes.push({ kind: "importCall", node, specifier: node.arguments[0] });
    }
    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
  return nodes;
}

function rewriteDeclarations(file, text, ext) {
  const sourceFile = ts.createSourceFile(
    file,
    text,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TS
  );
  const edits = [];
  const cjsMode = ext === ".cjs";

  for (const entry of collectSpecifierNodes(sourceFile)) {
    const spec = entry.specifier.text;
    const next = resolveRelativeSpecifier(file, spec, ext);
    if (next !== spec) {
      edits.push({
        start: entry.specifier.getStart(sourceFile) + 1,
        end: entry.specifier.getEnd() - 1,
        next,
      });
    }

    // CJS declarations that type-import an ESM package need resolution-mode
    // so node16/nodenext do not raise TS1541 / TS1542. Zod has types for both,
    // and jods/zod re-exports its values, where the attribute is an error.
    if (cjsMode && !spec.startsWith(".") && spec !== "zod") {
      if (entry.kind === "decl" && !entry.node.attributes) {
        edits.push({
          start: entry.specifier.getEnd(),
          end: entry.specifier.getEnd(),
          next: ' with { "resolution-mode": "import" }',
        });
      } else if (entry.kind === "importType" && !entry.node.attributes) {
        edits.push({
          start: entry.specifier.getEnd(),
          end: entry.specifier.getEnd(),
          next: ', { with: { "resolution-mode": "import" } }',
        });
      }
    }
  }

  edits.sort((a, b) => b.start - a.start);
  let out = text;
  for (const edit of edits) {
    out = out.slice(0, edit.start) + edit.next + out.slice(edit.end);
  }
  return out;
}

if (!existsSync(dist)) {
  console.error("[fix-dts-extensions] dist/ is missing; run tsc first");
  process.exit(1);
}

const files = walk(dist);
for (const file of files) {
  if (file.endsWith(".d.cts")) unlinkSync(file);
}

const dtsFiles = files.filter((file) => file.endsWith(".d.ts"));
if (dtsFiles.length === 0) {
  console.error("[fix-dts-extensions] no dist/**/*.d.ts files found");
  process.exit(1);
}

let rewritten = 0;
for (const file of dtsFiles) {
  const original = readFileSync(file, "utf8");
  const esm = rewriteDeclarations(file, original, ".js");
  if (esm !== original) {
    writeFileSync(file, esm);
    rewritten += 1;
  }

  const ctsPath = file.replace(/\.d\.ts$/, ".d.cts");
  const cjs = rewriteDeclarations(file, esm, ".cjs");
  writeFileSync(ctsPath, cjs);
}

console.log(
  `[fix-dts-extensions] updated ${rewritten}/${dtsFiles.length} .d.ts files and wrote matching .d.cts`
);
