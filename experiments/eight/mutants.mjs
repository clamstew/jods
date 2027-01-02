// node mutants.mjs <how many for each app> <seed> <name of the set> [names of sets to leave out, with commas]: small mistakes in the ten apps of
// bench/agents/solutions/jods, one in each copy. Also exports what the other scripts need to build an app.
import { createRequire } from "node:module"; import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"; import { join, resolve } from "node:path"; import { tmpdir } from "node:os"; import { plugin } from "./play/cover.mjs";
export const root = resolve(import.meta.dirname, "../.."), work = process.env.OUT ?? join(tmpdir(), "jods-play"); // after `pnpm build`
const agents = join(root, "bench/agents"), out = join(work, process.argv[4] ?? "apps");
const req = createRequire(root + "/package.json"), ts = req("typescript"), { build } = createRequire(req.resolve("vite"))("esbuild");
export const aliasOf = (root) => { const { exports } = JSON.parse(readFileSync(join(root, "package.json"), "utf8")); return Object.fromEntries(Object.entries(exports).flatMap(([p, to]) => { const f = [to].flatMap(function find(x) { return typeof x === "string" ? x : (x.production ?? x.import ?? x.default) && find(x.production ?? x.import ?? x.default); })[0]; return f?.endsWith(".js") && !p.includes("*") ? [["jods" + p.slice(1), resolve(root, f)]] : []; }).sort(([a], [b]) => b.length - a.length)); };
export const alias = aliasOf(root);
const S = ts.SyntaxKind, swap = { [S.LessThanToken]: "<=", [S.LessThanEqualsToken]: "<", [S.GreaterThanToken]: ">=", [S.GreaterThanEqualsToken]: ">", [S.EqualsEqualsEqualsToken]: "!==", [S.ExclamationEqualsEqualsToken]: "===", [S.PlusToken]: "-", [S.MinusToken]: "+", [S.AsteriskToken]: "/", [S.AmpersandAmpersandToken]: "||", [S.BarBarToken]: "&&", [S.QuestionQuestionToken]: "&&" };
/** All small mistakes that this finds in one file: [from, to, new text, what] */
export function slips(text, file) {
  const src = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true), found = [], add = (n, t, what) => found.push([n.getStart(src), n.getEnd(), t, what]);
  const visit = (n) => {
    if (ts.isImportDeclaration(n) || ts.isTypeAliasDeclaration(n) || ts.isInterfaceDeclaration(n) || ts.isTypeNode(n)) return;
    if (ts.isBinaryExpression(n) && swap[n.operatorToken.kind]) { const isText = /["'`]/.test(n.getText(src)) && n.operatorToken.kind === S.PlusToken; if (!isText) add(n.operatorToken, swap[n.operatorToken.kind], "another operator"); }
    if (ts.isConditionalExpression(n) || ts.isIfStatement(n)) { const c = n.condition ?? n.expression; add(c, `!(${c.getText(src)})`, "the opposite condition"); }
    if (ts.isIfStatement(n) && !n.elseStatement && ts.isReturnStatement(n.thenStatement)) add(n, ";", "a check that is missing");
    if (ts.isExpressionStatement(n) && !/\.define\(|#app|append\(/.test(n.getText(src))) add(n, ";", "a line that is missing");
    if (ts.isPrefixUnaryExpression(n) && n.operator === S.ExclamationToken) add(n, n.operand.getText(src), "a missing `!`");
    if (ts.isNumericLiteral(n)) add(n, String(+n.text + 1), "a number that is 1 too high");
    if (n.kind === S.TrueKeyword || n.kind === S.FalseKeyword) add(n, n.kind === S.TrueKeyword ? "false" : "true", "true and false mixed up");
    if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && /^(trim|filter|sort|reverse|toLowerCase|slice|abs|round|preventDefault|stopPropagation)$/.test(n.expression.name.text) && !/^(Math)$/.test(n.expression.expression.getText(src))) add(n, n.expression.expression.getText(src), `.${n.expression.name.text}() is missing`);
    ts.forEachChild(n, visit);
  };
  visit(src); return found;
}
/** The stores of an app are in `window.__stores`: there is no need to guess what its state is. Only for files of the app, not inside of jods. */
const stores = { name: "stores", setup(b) { b.onResolve({ filter: /^jods$/ }, async (a) => (a.pluginData === "real" || /node_modules|\/dist\/|\/package\//.test(a.importer) ? undefined : { path: "jods", namespace: "seen", pluginData: a.resolveDir })); b.onLoad({ filter: /.*/, namespace: "seen" }, ({ pluginData }) => ({ contents: 'import { store as real } from "jods-real"; export * from "jods-real"; export const store = (x) => { const s = real(x); (window.__stores ??= []).push(s); return s; };', resolveDir: pluginData })); } };
export async function bundle(dir, to, lib = alias) {
  mkdirSync(to, { recursive: true }); const places = [];
  await build({ entryPoints: [join(dir, "main.ts")], outfile: join(to, "main.js"), alias: { "jods-real": lib.jods, ...Object.fromEntries(Object.entries(lib).filter(([k]) => k !== "jods")) }, bundle: true, format: "iife", target: "es2022", define: { "process.env.NODE_ENV": '"production"' }, loader: { ".json": "json" }, logLevel: "silent", plugins: [stores, plugin(ts, dir, places), { name: "node", setup(b) { b.onResolve({ filter: /^node:/ }, ({ path }) => ({ path, namespace: "node" })); b.onLoad({ filter: /.*/, namespace: "node" }, () => ({ contents: "module.exports = {}", loader: "js" })); } }] }); writeFileSync(join(to, "places.json"), JSON.stringify(places));
  if (existsSync(join(dir, "style.css"))) cpSync(join(dir, "style.css"), join(to, "style.css"));
  const css = ["main.css", "style.css"].filter((f) => existsSync(join(to, f)));
  writeFileSync(join(to, "index.html"), `<!doctype html><html lang="en"><head><meta charset="UTF-8"><title>App</title>${css.map((f) => `<link rel="stylesheet" href="/${f}">`).join("")}</head><body><div id="app"></div><script type="module" src="/main.js"></script></body></html>`);
}
if (process.argv[1]?.endsWith("mutants.mjs")) {
  const many = +process.argv[2] || 20; rmSync(out, { recursive: true, force: true }); let seed = +process.argv[3] || 7; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff; const list = []; const known = new Set((process.argv[5]?.split(",") ?? []).flatMap((s) => JSON.parse(readFileSync(join(work, s, "list.json"), "utf8"))).map((x) => `${x.app} ${x.file} ${x.at} ${x.what}`));
  for (const app of readdirSync(join(agents, "solutions/jods"))) {
    const task = app.replace("-followup", ""), dir = join(out, app), src = join(dir, "src"); mkdirSync(src, { recursive: true });
    for (const [a, b] of [[join(agents, "templates/shared/src"), src], [join(agents, "tasks", task, "files"), dir], [join(agents, "solutions/jods", app), src]]) if (existsSync(a)) cpSync(a, b, { recursive: true });
    await bundle(src, join(dir, "0"));
    const all = readdirSync(src).filter((f) => f.endsWith(".ts")).flatMap((f) => slips(readFileSync(join(src, f), "utf8"), f).map((x) => [f, ...x])).filter(([f, a, , , what]) => !known.has(`${app} ${f} ${a} ${what}`)); let n = 0; const total = all.length;
    while (n < many && all.length) {
      const [f, a, b, text, what] = all.splice(Math.floor(rnd() * all.length), 1)[0], was = readFileSync(join(src, f), "utf8"), line = was.slice(0, a).split("\n").length, now = was.slice(0, a) + text + was.slice(b);
      writeFileSync(join(src, f), now); try { await bundle(src, join(dir, String(n + 1))); list.push({ app, n: ++n, file: f, at: a, line, what, was: was.slice(a, b).slice(0, 120), now: text.slice(0, 120) }); } catch {} writeFileSync(join(src, f), was);
    }
    console.log(app.padEnd(18), total, "possible,", n, "taken");
  }
  writeFileSync(join(out, "list.json"), JSON.stringify(list, null, 1)); console.log(list.length, "broken apps");
}
