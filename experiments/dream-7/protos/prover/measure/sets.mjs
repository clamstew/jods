// Builds the sets of apps to measure: node measure/sets.mjs   -> work/<set>/<id>/dist and work/sets.json
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs"; import { join, relative } from "node:path";
import { createRequire } from "node:module";
import { bugs } from "../lib/bugs.mjs"; import { plant } from "../lib/plant.mjs"; import { buildApp } from "../lib/build.mjs";
const P = join(import.meta.dirname, ".."), protos = join(P, ".."), agents = join(P, "../../main/bench/agents"), W = join(P, "work");
const ts = createRequire(join(P, "../../main/package.json"))("typescript");
const { broken } = await import(join(agents, "broken.mjs"));
const out = [];
const add = async (set, id, task, from, edits, extra = {}) => {
  const base = join(W, set, id), app = join(base, "app"), src = join(app, "src"), dist = join(base, "dist");
  const row = { set, id, task, src, dist, ...extra };
  try { plant(from, src, edits); giveFiles(task, app); if (extra.lib === "jods-both") cpSync(join(agents, "templates/jods-both"), app, { recursive: true, force: false }); await buildApp(app, dist, extra); } catch (e) { row.buildError = String(e.message).slice(0, 300); }
  out.push(row);
};
const giveFiles = (task, app) => { const f = join(agents, "tasks", task.replace("-followup", ""), "files"); if (existsSync(f)) cpSync(f, app, { recursive: true }); };
const three = ["packing", "orders", "timers"];
// correct apps
for (const t of [...three, "counter"]) for (const b of ["base-jods", "base-preact", "base-lit-html"])
  if (existsSync(join(protos, b, "apps", t))) await add("correct", `${b}-${t}`, t, join(protos, b, "apps", t), [], { lib: b.slice(5), jsx: "preact" });
const jsxOf = (v) => (v === "react" ? "react" : "preact");
for (const v of readdirSync(join(agents, "solutions"))) for (const t of readdirSync(join(agents, "solutions", v))) {
  const from = join(agents, "solutions", v, t);
  await add("solutions", `${v}-${t}`, t, from, [], { lib: v, jsx: jsxOf(v) });
}
// my 30
for (const [id, task, kind, what, edits] of bugs) await add("mine", id, task, join(P, "apps", task), edits, { lib: "jods", kind, what });
// mistakes that others planted for the benchmark
let n = 0;
for (const [name, list] of Object.entries(broken)) for (const { name: what, edits, fails } of list) {
  const [v, t] = name.split("/");
  await add("theirs", `B${String(++n).padStart(2, "0")}`, t, join(agents, "solutions", v, t), edits, { lib: v, jsx: jsxOf(v), what, fails });
}
// apps that agents wrote, as they are
let k = 0;
for (const a of readdirSync("/srv/apps")) for (const b of readdirSync(join("/srv/apps", a)).filter((x) => x.startsWith("app-"))) {
  const from = join("/srv/apps", a, b); if (!existsSync(join(from, "src"))) continue;
  const task = /Tea/.test(readFileSync(join(from, "TASK.md"), "utf8")) ? "orders" : /Kitchen/.test(readFileSync(join(from, "TASK.md"), "utf8")) ? "timers" : "packing";
  const all = readdirSync(join(from, "src")).map((f) => readFileSync(join(from, "src", f), "utf8")).join("\n");
  const lib = /from "react"/.test(all) ? "react" : /"jods/.test(all) ? "jods" : /preact/.test(all) ? "preact" : "plain";
  await add("wild", `W${String(++k).padStart(2, "0")}-${lib}`, task, join(from, "src"), [], { lib, jsx: jsxOf(lib) });
}
// apps that agents wrote for bench/review, correct and with the mistakes that others planted there. Agents have reviewed the same ones.
{ const dir = join(P, "../../main/bench/review"), { bugs: known, edits: all } = await import(join(dir, "bugs.mjs"));
  for (const a of readdirSync(join(dir, "apps"))) { const [v, t] = a.split("-"), from = existsSync(join(dir, "apps", a, "src")) ? join(dir, "apps", a, "src") : join(dir, "apps", a);
    await add("review", a, t, from, [], { lib: v, jsx: jsxOf(v) });
    for (const [bug, edits] of Object.entries(all[a])) await add("reviewbugs", `${a}+${bug}`, t, from, edits, { lib: v, jsx: jsxOf(v), what: known[t][bug].text, fails: [known[t][bug].test] }); } }
// random mutants of base-jods: nobody chose them
let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const flip = { "===": "!==", "!==": "===", "<": "<=", "<=": "<", ">": ">=", ">=": ">", "+": "-", "-": "+", "*": "/", "/": "*", "&&": "||", "||": "&&", "??": "&&", "+=": "-=" };
for (const task of three) {
  const all = [];
  for (const file of ["state.ts", "main.ts"]) {
    const text = readFileSync(join(P, "apps", task, file), "utf8"), src = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
    const at = (a, b, to, what) => all.push({ file, a, b, to, what: `${file}:${src.getLineAndCharacterOfPosition(a).line + 1} ${what}` });
    const cut = (s) => s.replace(/\s+/g, " ").slice(0, 60);
    const visit = (x) => {
      if (ts.isImportDeclaration(x) || ts.isTypeNode(x) || ts.isTypeAliasDeclaration(x)) return;
      if (ts.isBinaryExpression(x) && flip[x.operatorToken.getText()]) at(x.operatorToken.getStart(), x.operatorToken.end, flip[x.operatorToken.getText()], `${cut(x.getText())} : ${x.operatorToken.getText()} -> ${flip[x.operatorToken.getText()]}`);
      if (ts.isExpressionStatement(x) && ts.isBlock(x.parent)) at(x.getStart(), x.end, "", `without: ${cut(x.getText())}`);
      if (ts.isPrefixUnaryExpression(x) && x.operator === ts.SyntaxKind.ExclamationToken) at(x.getStart(), x.operand.getStart(), "", `${cut(x.parent.getText())} : without !`);
      if (ts.isIfStatement(x)) at(x.expression.getStart(), x.expression.end, `!(${x.expression.getText()})`, `if (${cut(x.expression.getText())}) : turned around`), at(x.expression.getStart(), x.expression.end, `false && (${x.expression.getText()})`, `if (${cut(x.expression.getText())}) : never`);
      if (ts.isNumericLiteral(x) && !ts.isLiteralTypeNode(x.parent)) at(x.getStart(), x.end, String(Number(x.text.replace(/_/g, "")) + 1), `${cut(x.parent.getText())} : ${x.text} -> +1`);
      if (x.kind === ts.SyntaxKind.TrueKeyword || x.kind === ts.SyntaxKind.FalseKeyword) at(x.getStart(), x.end, x.kind === ts.SyntaxKind.TrueKeyword ? "false" : "true", `${cut(x.parent.getText())} : turned around`);
      if (ts.isCallExpression(x) && ts.isPropertyAccessExpression(x.expression) && ["trim", "filter", "sort"].includes(x.expression.name.text)) at(x.expression.expression.end, x.end, "", `${cut(x.getText())} : without .${x.expression.name.text}()`);
      ts.forEachChild(x, visit);
    };
    visit(src);
  }
  for (let i = 0; i < 14; i++) {
    const [m] = all.splice(Math.floor(rnd() * all.length), 1); const text = readFileSync(join(P, "apps", task, m.file), "utf8");
    const id = `M-${task[0]}${i + 1}`, base = join(W, "mutants", id), app = join(base, "app/src"); cpSync(join(P, "apps", task), app, { recursive: true });
    writeFileSync(join(app, m.file), text.slice(0, m.a) + m.to + text.slice(m.b));
    const row = { set: "mutants", id, task, src: app, dist: join(base, "dist"), lib: "jods", what: m.what };
    try { await buildApp(join(base, "app"), row.dist); } catch (e) { row.buildError = String(e.message).slice(0, 200); }
    out.push(row);
  }
}
writeFileSync(join(W, "sets.json"), JSON.stringify(out, null, 1));
const c = {}; for (const r of out) (c[r.set] ??= [0, 0])[r.buildError ? 1 : 0]++; console.log(c); for (const r of out) if (r.buildError) console.log(r.id, r.buildError.split("\n").slice(0, 3).join(" "));
