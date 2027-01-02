// Counts which branches of an app run: `__c[n]++` at the beginning of each function, branch and loop.
import { createRequire } from "node:module"; import { readFileSync } from "node:fs"; import { relative } from "node:path";
/** ts: the TypeScript module. Gives the new text, and for each number the place in the file: [line, from, to] */
export function count(ts, text, file, first) {
  const src = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true), put = [], places = []; let n = first;
  const at = (node) => { places.push([file, src.getLineAndCharacterOfPosition(node.getStart(src)).line + 1, node.getStart(src), node.getEnd()]); return `__c[${n++}]++`; };
  const around = (node) => { const c = at(node); put.push([node.getStart(src), 1, `(${c},`], [node.getEnd(), 0, ")"]); };
  const block = (node) => { const c = at(node); if (ts.isBlock(node)) put.push([node.getStart(src) + 1, 1, c + ";"]); else put.push([node.getStart(src), 1, `{${c};`], [node.getEnd(), 0, "}"]); };
  const visit = (node) => {
    if (ts.isTypeNode(node) || ts.isImportDeclaration(node) || ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) return;
    if (ts.isFunctionLike(node) && node.body) ts.isBlock(node.body) ? block(node.body) : around(node.body);
    if (ts.isIfStatement(node)) { if (node.elseStatement) block(node.elseStatement); else { places.push([file, src.getLineAndCharacterOfPosition(node.getStart(src)).line + 1, node.getEnd(), node.getEnd()]); put.push([node.getEnd(), 0, ` else{__c[${n++}]++}`]); } block(node.thenStatement); }
    if (ts.isConditionalExpression(node)) around(node.whenTrue), around(node.whenFalse);
    if (ts.isBinaryExpression(node) && [ts.SyntaxKind.AmpersandAmpersandToken, ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken].includes(node.operatorToken.kind)) around(node.right);
    if (ts.isIterationStatement(node, false)) block(node.statement);
    if (ts.isCaseOrDefaultClause(node) && node.statements.length) { const c = at(node); put.push([node.statements[0].getStart(src), 1, c + ";"]); }
    ts.forEachChild(node, visit);
  };
  visit(src);
  // From the back. At one place: what ends there comes before what begins there, inner ends before outer ones
  let out = text; for (const [i, x] of put.map((p, i) => [i, p]).sort(([i, a], [j, b]) => b[0] - a[0] || b[1] - a[1] || (a[1] ? j - i : i - j))) out = out.slice(0, x[0]) + x[2] + out.slice(x[0]);
  return { text: "const __c=(window.__c??=new Uint32Array(8192));" + out, places, next: n };
}
export const plugin = (ts, dir, places) => ({ name: "count", setup(b) { b.onLoad({ filter: /\.[jt]sx?$/ }, ({ path }) => { if (!path.startsWith(dir) || path.includes("node_modules")) return; const r = count(ts, readFileSync(path, "utf8"), relative(dir, path), places.length); places.push(...r.places); return { contents: r.text, loader: path.endsWith("x") ? "tsx" : "ts" }; }); } });
