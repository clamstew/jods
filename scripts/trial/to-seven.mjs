// Writes the tests of 6.x in the way of 7.0. CHANGES src/__tests__. Always starts from the tests in git (REF, default HEAD), so it can run again.
//   node scripts/trial/to-seven.mjs --overwrite [levels.json]
// What it does: s.subscribe(fn) becomes onUpdate(s, fn), s.getState() becomes json(s). Then, for each test, the level in levels.json:
//   0  nothing more. The default for a test where nobody listens
//   1  flush() before an expect() that comes after something else. The default for a test with a subscriber, an element, undo ...
//   2  flush() after each statement that does something
//   9  as in git, with the new names only. For a person to look at
// and "helpers": 1 for a file puts flush() behind each write in the functions outside of its tests
// levels.json: { "core/store/x.test.ts": { "120": 2 } }, the number is the line of the test in git. scripts/trial/levels.mjs makes it from a run.
import { execFileSync } from "node:child_process"; import { readFileSync, readdirSync, writeFileSync } from "node:fs"; import { createRequire } from "node:module"; import { dirname, relative, resolve } from "node:path";

// The tests were edited by hand after this script had done its part. It starts from the tests of 6.2.1 again.
if (!process.argv.includes("--overwrite")) {
  console.error("This writes src/__tests__ anew and loses what was edited by hand since. For a try on a copy: --overwrite");
  process.exit(1);
}
const ts = createRequire(import.meta.url)("typescript"), root = resolve(import.meta.dirname, "../.."), dir = root + "/src/__tests__", ref = process.env.REF || "HEAD";
const file = process.argv.slice(2).find((x) => x !== "--overwrite"), levels = file ? JSON.parse(readFileSync(file, "utf8")) : {};
const listens = /\b(onUpdate|follow|subscribe|history|define|useJods|mount|persist|sync|connect\w*|stream|render)\(|appendChild|\.append\(|innerHTML/;
const git = (path) => { try { return execFileSync("git", ["show", `${ref}:src/__tests__/${path}`], { cwd: root, encoding: "utf8", maxBuffer: 1e8, stdio: ["ignore", "pipe", "ignore"] }); } catch { return null; } };
let files = 0, count = { names: 0, 0: 0, 1: 0, 2: 0, 9: 0 };
for (const path of readdirSync(dir, { recursive: true }).sort()) {
  if (!/\.test\.tsx?$/.test(path) || path.startsWith("seven/")) continue;
  const text = git(path); if (text === null) continue;
  const src = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, path.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const edits = [], want = new Set(), engine = new Set(), own = levels[path] || {};
  const put = (from, to, by) => edits.push([from, to, by]);
  // names that the file already uses for something of its own
  const taken = new Set(); const bound = (x) => { if ((ts.isVariableDeclaration(x) || ts.isParameter(x) || ts.isFunctionDeclaration(x) || ts.isBindingElement(x)) && x.name && ts.isIdentifier(x.name)) taken.add(x.name.text); ts.forEachChild(x, bound); }; bound(src);
  const imported = new Set(); for (const s of src.statements) if (ts.isImportDeclaration(s)) for (const e of s.importClause?.namedBindings?.elements ?? []) imported.add(e.name.text);
  const name = (n, from = want) => { const as = taken.has(n) ? "jods" + n[0].toUpperCase() + n.slice(1) : n; if (!imported.has(as)) from.add(as === n ? n : `${n} as ${as}`); return as; };
  const bare = (e) => { while (ts.isParenthesizedExpression(e)) e = e.expression; return e.getText(src); };
  const names = (x) => {
    ts.forEachChild(x, names); // from the inside to the outside, so that a call in a call works
    if (!ts.isCallExpression(x) || !ts.isPropertyAccessExpression(x.expression) || x.expression.questionDotToken) return;
    const of = x.expression.expression, what = x.expression.name.text, start = x.getStart(src);
    if (what === "getState" && !x.arguments.length) { put(start, of.getStart(src), name("json") + "("); if (ts.isParenthesizedExpression(of)) { put(of.getStart(src), of.expression.getStart(src), ""); put(of.expression.end, x.end, ")"); } else put(of.end, x.end, ")"); count.names++; }
    if (what === "subscribe" && x.arguments.length && !ts.isSpreadElement(x.arguments[0])) {
      const quiet = x.arguments[1] && /skipInitialCall: true/.test(x.arguments[1].getText(src)); if (x.arguments[1] && !quiet) return;
      const inner = ts.isParenthesizedExpression(of) ? of.expression : of, open = quiet ? `${name("subscribe", engine)}(${name("storeOf", engine)}(` : name("onUpdate") + "(";
      put(start, inner.getStart(src), open); put(inner.end, x.arguments[0].getStart(src), quiet ? "), " : ", "); if (quiet) put(x.arguments[0].end, x.end, ", true)"); count.names++;
    }
  };
  names(src);
  const isExpect = (s) => ts.isExpressionStatement(s) && /^(await )?expect\b/.test(s.getText(src));
  const does = (s) => ts.isExpressionStatement(s) && !isExpect(s) && !/^(await |vi\.|flush\(|cleanup|define\(|customElements\.|console\.)/.test(s.getText(src));
  const space = (s) => { const at = s.getStart(src), line = text.lastIndexOf("\n", at - 1) + 1; return /^\s*$/.test(text.slice(line, at)) ? text.slice(line, at) : null; };
  const test = (body, level) => {
    const look = (x) => {
      if (ts.isBlock(x)) x.statements.forEach((s, i) => {
        const pad = space(s); if (pad === null) return;
        if (level === 1 && isExpect(s) && i && !isExpect(x.statements[i - 1]) && !/^(const|let) \w+ = (vi\.fn|store|\[|\{)|^(await |flush\()|^((const|let) \w+ = )?(onUpdate|follow|[\w.]+\.subscribe)\(/.test(x.statements[i - 1].getText(src))) put(s.getStart(src), s.getStart(src), name("flush") + "();\n" + pad);
        if (level === 2 && does(s)) put(s.end, s.end, "\n" + pad + name("flush") + "();");
      });
      ts.forEachChild(x, look);
    };
    look(body);
  };
  // Functions outside of the tests, if levels.json says "helpers" for this file: flush() after each write to a property, and after a call of a function that was given
  const mutates = /^(push|pop|shift|unshift|splice|sort|reverse|fill|copyWithin|undo|redo|travelTo|clear|click|dispatchEvent|append|appendChild|remove)$/;
  const writes = (s, given) => {
    if (!ts.isExpressionStatement(s)) return false; let e = s.expression; while (ts.isParenthesizedExpression(e) || ts.isVoidExpression(e)) e = e.expression;
    const place = (x) => ts.isPropertyAccessExpression(x) || ts.isElementAccessExpression(x);
    if (ts.isBinaryExpression(e)) return e.operatorToken.kind >= ts.SyntaxKind.FirstAssignment && e.operatorToken.kind <= ts.SyntaxKind.LastAssignment && place(e.left);
    if (ts.isPostfixUnaryExpression(e) || ts.isPrefixUnaryExpression(e)) return place(e.operand);
    if (ts.isDeleteExpression(e)) return true;
    return ts.isCallExpression(e) && ((ts.isIdentifier(e.expression) && given.has(e.expression.text)) || ts.isElementAccessExpression(e.expression) || (ts.isPropertyAccessExpression(e.expression) && (mutates.test(e.expression.name.text) || given.has(e.expression.name.text))));
  };
  const helper = (x, given) => {
    if (ts.isFunctionLike(x)) { given = new Set(given); const add = (n) => { if (ts.isIdentifier(n)) given.add(n.text); else n.elements?.forEach((e) => e.name && add(e.name)); }; x.parameters.forEach((p) => add(p.name)); }
    if (ts.isCallExpression(x) && /^(it|test|onUpdate|follow|subscribe|computed|vi\.fn|describe\.each)\b|\.subscribe$/.test(x.expression.getText(src))) return;
    if (ts.isBlock(x)) x.statements.forEach((s) => { const pad = space(s); if (pad !== null && writes(s, given)) put(s.end, s.end, "\n" + pad + name("flush") + "();"); });
    ts.forEachChild(x, (c) => helper(c, given));
  };
  if (own.helpers) helper(src, new Set());
  const tests = (x) => {
    if (ts.isCallExpression(x)) {
      const callee = x.expression.getText(src), fn = x.arguments.find((a) => ts.isArrowFunction(a) || ts.isFunctionExpression(a));
      if (/^(it|test)\b/.test(callee) && fn) {
        const line = src.getLineAndCharacterOfPosition(x.getStart(src)).line + 1, level = own[line] ?? (listens.test(fn.getText(src)) ? 1 : 0);
        count[level]++; if (level === 1 || level === 2) test(fn.body, level); return;
      }
    }
    ts.forEachChild(x, tests);
  };
  tests(src);
  if (!edits.length) { writeFileSync(`${dir}/${path}`, text); continue; }
  const add = (set, file) => {
    if (!set.size) return; const at = src.statements.filter(ts.isImportDeclaration), to = resolve(root, "src", file), here = dirname(`${dir}/${path}`);
    const same = at.find((s) => { const m = s.moduleSpecifier.text; if (!m.startsWith(".") || s.importClause?.isTypeOnly || !s.importClause?.namedBindings?.elements) return false; const p = resolve(here, m); return p === to || p + "/index" === to; });
    if (same) { const l = same.importClause.namedBindings.elements; put(l.end, l.end, (l.hasTrailingComma ? " " : ", ") + [...set].sort().join(", ")); }
    else { let m = relative(here, to); if (!m.startsWith(".")) m = "./" + m; const last = at.at(-1); put(last.end, last.end, `\nimport { ${[...set].sort().join(", ")} } from "${m}";`); }
  };
  add(want, "index"); add(engine, "core/store/engine");
  let out = text; for (const [from, to, by] of edits.map((e, i) => [...e, i]).sort((a, b) => b[0] - a[0] || b[1] - a[1] || b[3] - a[3])) out = out.slice(0, from) + by + out.slice(to);
  writeFileSync(`${dir}/${path}`, out); if (out !== text) files++;
}
console.log(files, "files changed,", count.names, "names, tests on each level:", count);
