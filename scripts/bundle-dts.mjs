#!/usr/bin/env node
/**
 * Makes one declaration file for each public entry, next to its JavaScript:
 * dist/element.js, dist/element.cjs, dist/element.d.ts, dist/element.d.cts.
 *
 * tsc writes one file for each source file into dist/.types. Most of them only
 * matter inside the package, and a reader (a person or a coding agent) had to
 * follow three or four of them to see one signature. Here each entry gets what
 * its exports need, exports first, and nothing else. TypeScript finds the file
 * by its name, so package.json needs no `types` for it.
 *
 * What `jods`, `jods/history`, `jods/element` or `jods/html` export is imported from there, so
 * a `Store` is the same type everywhere, and `JodsElement` of `jods/web` is that of `jods/element`. fix-dts-extensions.mjs then writes the .d.cts.
 *
 * A new entry needs no line here, nor does a development build (`live.dev.js`)
 * for one: `exports` in package.json is enough. For TypeScript's old "node" resolution add
 * the entry to `typesVersions` too. `pnpm check:integration-dts` says so if it is missing.
 */
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");
const types = join(dist, ".types");
/** Other entries import from these. The rest is copied where it is needed. */
const SHARED = ["index", "history", "element", "html"];

const fail = (message) => {
  console.error(`[bundle-dts] ${message}`);
  process.exit(1);
};
if (!existsSync(types)) fail("dist/.types is missing; run tsc first");

/** dist/live-server.js is built from src/live/server.ts, dist/h.js from src/h/index.ts, ... */
function declarationOf(name) {
  const found = [name, `${name}/index`, `${name}-integration`, name.replace("-", "/")]
    .map((path) => join(types, `${path}.d.ts`))
    .find(existsSync);
  return found ?? fail(`no declarations for dist/${name}.js`);
}
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const entries = new Map(
  Object.entries(pkg.exports).map(([subpath, { import: file }]) => {
    if (!file) fail(`exports["${subpath}"] in package.json has no \`import\`: not an entry with types`);
    const name = basename(file.default ?? file, ".js");
    return [name, declarationOf(name)];
  })
);

const program = ts.createProgram([...entries.values()], {
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  target: ts.ScriptTarget.ES2022,
  jsx: ts.JsxEmit.ReactJSX,
  types: [],
});
const checker = program.getTypeChecker();
const ours = (node) => node.getSourceFile().fileName.startsWith(types);
for (const file of program.getSourceFiles().filter(ours)) {
  // `declare global` and `declare module` belong to no export, so they would be lost here.
  const lost = file.statements.find(ts.isModuleDeclaration);
  if (lost) fail(`${file.fileName}: cannot take over \`declare ${lost.getText(file).match(/(global|module|namespace)[^{]*/)?.[0].trim()}\``);
}

/** Follows imports and exports to where a name is declared, here or in another package. */
function origin(symbol) {
  while (symbol.flags & ts.SymbolFlags.Alias) {
    const node = symbol.declarations[0];
    const from = ts.findAncestor(node, (n) => n.moduleSpecifier)?.moduleSpecifier.text;
    if (from && !from.startsWith(".")) {
      return { from, name: (node.propertyName ?? node.name).text };
    }
    symbol = checker.getImmediateAliasedSymbol(symbol);
  }
  return { symbol };
}

const statementOf = (declaration) =>
  ts.isVariableDeclaration(declaration) ? declaration.parent.parent : declaration;
const isTopLevel = (symbol) =>
  symbol.declarations?.some((d) => ours(d) && statementOf(d).parent && ts.isSourceFile(statementOf(d).parent));
const isModule = (symbol) => symbol?.declarations?.some((d) => ts.isSourceFile(d) && ours(d));

const exportsOf = new Map(
  [...entries].map(([name, file]) => {
    const source = program.getSourceFile(file);
    // What runs first, then types, each in the order of the entry. `export *` comes last.
    const place = (symbol) => {
      const [node] = symbol.declarations;
      return node.getSourceFile() === source ? node.pos : source.end;
    };
    const found = checker.getExportsOfModule(checker.getSymbolAtLocation(source)).map((symbol) => {
      const target = origin(symbol);
      const isType = target.symbol && !(target.symbol.flags & ts.SymbolFlags.Value);
      return { as: symbol.name, ...target, place: place(symbol) + (isType ? 1e6 : 0) };
    });
    return [name, found.sort((a, b) => a.place - b.place)];
  })
);
/** The entry that others import this from, and its name there. */
function sharedBy(symbol) {
  for (const entry of SHARED) {
    const found = exportsOf.get(entry).find((e) => e.symbol === symbol);
    if (found) return { entry, name: found.as };
  }
}

const copies = new Map();

function bundle(entry) {
  const exported = exportsOf.get(entry);
  if (exported.some((e) => e.as === "default")) fail(`${entry}: no \`export default\` in an entry, give it a name`);
  const names = new Map(); // symbol or "module name" -> the name it has in this file
  const taken = new Map();
  const imports = new Map(); // module -> [name, name here]
  const queue = [];
  const globals = new Set();

  const claim = (key, wanted) => {
    let name = wanted;
    for (let i = 1; taken.has(name) && taken.get(name) !== key; i++) name = `${wanted}_${i}`;
    taken.set(name, key);
    names.set(key, name);
    return name;
  };
  const importFrom = (from, name, key) => {
    if (!names.has(key)) {
      if (!imports.has(from)) imports.set(from, []);
      imports.get(from).push([name, claim(key, name)]);
    }
    return names.get(key);
  };
  /** The name to write for something that is declared at the top of a file. */
  const nameOf = (target) => {
    if (target.from) return importFrom(target.from, target.name, `${target.from} ${target.name}`);
    const { symbol } = target;
    const shared = sharedBy(symbol);
    if (shared && shared.entry !== entry) {
      return importFrom(`./${shared.entry}.js`, shared.name, symbol);
    }
    if (!names.has(symbol)) {
      const own = exported.find((e) => e.symbol === symbol);
      claim(symbol, own?.as ?? symbol.name);
      queue.push(symbol);
    }
    return names.get(symbol);
  };

  const again = []; // exports of another entry or package
  for (const e of exported) {
    const shared = e.symbol && sharedBy(e.symbol);
    if (e.from) again.push([e.from, e.name, e.as]);
    else if (shared && shared.entry !== entry) again.push([`./${shared.entry}.js`, shared.name, e.as]);
    else nameOf(e);
  }

  const blocks = [];
  while (queue.length) {
    const symbol = queue.shift();
    const name = names.get(symbol);
    const isExported = exported.some((e) => e.symbol === symbol && e.as === name);
    const statements = new Set(symbol.declarations.map(statementOf));
    for (const statement of statements) {
      if (
        ts.isClassDeclaration(statement) ||
        (ts.isVariableStatement(statement) && /unique symbol/.test(statement.getText()))
      ) {
        const other = copies.get(symbol);
        if (other && other !== entry) {
          fail(`${symbol.name} is in ${other} and ${entry}: two copies are not the same type. Export it from one of ${SHARED}.`);
        }
        copies.set(symbol, entry);
      }
      blocks.push(print(statement, symbol, name, isExported));
    }
  }

  function print(statement, symbol, name, isExported) {
    const file = statement.getSourceFile();
    const start = statement.getStart(file);
    const edits = [];
    const replace = (from, to, text) => edits.push({ from: from - start, to: to - start, text });

    for (const modifier of statement.modifiers ?? []) {
      if (
        [ts.SyntaxKind.ExportKeyword, ts.SyntaxKind.DeclareKeyword, ts.SyntaxKind.DefaultKeyword].includes(modifier.kind)
      ) {
        replace(modifier.getStart(file), modifier.end + 1, "");
      }
    }

    const visit = (node) => {
      if (ts.isImportTypeNode(node)) {
        node.typeArguments?.forEach(visit);
        if (!node.argument.literal.text.startsWith(".")) return; // another package
        const first = node.qualifier && (ts.isQualifiedName(node.qualifier) ? node.qualifier.left : node.qualifier);
        if (!first) fail(`${file.fileName}: import("...") without a name`);
        const target = origin(checker.getSymbolAtLocation(first));
        replace(node.getStart(file), first.end, (node.isTypeOf ? "typeof " : "") + nameOf(target));
        return;
      }
      // `import * as core from "../core"`: core.store is only store here
      if (ts.isQualifiedName(node)) {
        const left = checker.getSymbolAtLocation(node.left);
        if (left && isModule(origin(left).symbol)) {
          replace(node.getStart(file), node.end, nameOf(origin(checker.getSymbolAtLocation(node.right))));
          return;
        }
      }
      // Private members stay, on one line: a subclass must not use their names. As
      // `#private` they would not, and TypeScript refuses that word for ES5.
      if (ts.isClassDeclaration(node)) {
        const isPrivate = (m) => m.modifiers?.some((x) => x.kind === ts.SyntaxKind.PrivateKeyword);
        const names = node.members.filter(isPrivate).map((m) => `private ${m.name.getText(file)};`);
        node.name && visit(node.name);
        node.typeParameters?.forEach(visit);
        node.heritageClauses?.forEach(visit);
        for (const member of node.members) {
          if (isPrivate(member)) {
            replace(member.getFullStart(), member.end, names.length ? `\n    ${names.splice(0).join(" ")}` : "");
          } else visit(member);
        }
        return;
      }
      if (ts.isIdentifier(node)) {
        const found = checker.getSymbolAtLocation(node);
        if (found) {
          const target = origin(found);
          if (target.from || isTopLevel(target.symbol)) {
            const text = nameOf(target);
            if (text !== node.text) replace(node.getStart(file), node.end, text);
          } else if (!target.symbol.declarations?.some(ours)) globals.add(node.text);
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(statement);
    // `declare const a: A, b: B` is one statement: only what was asked for
    if (ts.isVariableStatement(statement)) {
      const { declarations } = statement.declarationList;
      const own = declarations.find((d) => symbol.declarations.includes(d));
      if (declarations.length > 1) {
        const inside = edits.filter((e) => e.from >= own.getStart(file) - start && e.to <= own.end - start);
        edits.splice(0, edits.length, ...inside);
        replace(start, own.getStart(file), "const ");
        replace(own.end, statement.end, ";");
      }
    }

    let text = statement.getText(file);
    for (const { from, to, text: next } of edits.sort((a, b) => b.from - a.from)) {
      text = text.slice(0, from) + next + text.slice(to);
    }
    const isType = ts.isInterfaceDeclaration(statement) || ts.isTypeAliasDeclaration(statement);
    const comment = statement.jsDoc?.at(-1)?.getText(file);
    return `${comment ? `${comment}\n` : ""}${isExported ? "export " : ""}${isType ? "" : "declare "}${text}`;
  }

  for (const [name, key] of taken) {
    if (globals.has(name) && typeof key !== "string") {
      fail(`${entry}: ${name} is also a global that this file uses. Rename one.`);
    }
  }

  const list = (pairs) => pairs.map(([a, b]) => (a === b ? a : `${a} as ${b}`)).join(", ");
  const parts = [];
  const head = headerOf(program.getSourceFile(entries.get(entry)));
  if (head) parts.push(head);
  for (const [from, pairs] of imports) parts.push(`import type { ${list(pairs)} } from "${from}";`);
  const groups = new Map();
  for (const [from, name, as] of again) {
    if (!groups.has(from)) groups.set(from, []);
    groups.get(from).push([name, as]);
  }
  parts.push(...blocks);
  const renamed = exported.filter((e) => e.symbol && names.has(e.symbol) && names.get(e.symbol) !== e.as);
  if (renamed.length) parts.push(`export { ${list(renamed.map((e) => [names.get(e.symbol), e.as]))} };`);
  for (const [from, pairs] of groups) parts.push(`export { ${list(pairs)} } from "${from}";`);
  parts.push("export {};"); // what has no `export` stays private
  return `${parts.join("\n")}\n`;
}

/**
 * The first comment of the entry's file, if it is about the file. As `//` lines, or an
 * editor shows it for the first export too.
 */
function headerOf(file) {
  const first = file.statements[0];
  const docs = first?.jsDoc ?? [];
  const about = ts.isImportDeclaration(first) || ts.isExportDeclaration(first) ? docs[0] : docs.length > 1 && docs[0];
  if (!about) return "";
  const lines = about.getText(file).slice(3, -2).split("\n").map((line) => line.replace(/^\s*\*? ?/, "").trimEnd());
  return lines.join("\n").trim().replace(/^/gm, "// ").replace(/ +$/gm, "");
}

for (const entry of entries.keys()) writeFileSync(join(dist, `${entry}.d.ts`), bundle(entry));
rmSync(types, { recursive: true });
console.log(`[bundle-dts] wrote ${entries.size} files`);
