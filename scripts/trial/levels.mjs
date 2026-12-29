// node scripts/trial/levels.mjs <results.json> <levels.json>: which tests need the next level in to-seven.mjs? Writes levels.json anew.
// The results: RESULTS=results.json npx vitest run --config scripts/trial/vitest.config.mjs
import { execFileSync } from "node:child_process"; import { existsSync, readFileSync, writeFileSync } from "node:fs"; import { createRequire } from "node:module"; import { resolve } from "node:path";
const ts = createRequire(import.meta.url)("typescript"), root = resolve(import.meta.dirname, "../.."), ref = process.env.REF || "HEAD", [, , results, file] = process.argv;
const levels = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {}, next = { 2: 0, 9: 0, "still wrong": 0, elsewhere: 0 };
const lines = (path, text) => { // the line of each test, in the order of the file
  const src = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, path.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS), all = [], look = (x) => { if (ts.isCallExpression(x) && /^(it|test)\b/.test(x.expression.getText(src)) && x.arguments.some((a) => ts.isArrowFunction(a) || ts.isFunctionExpression(a))) { const at = (n) => src.getLineAndCharacterOfPosition(n).line + 1; all.push([at(x.getStart(src)), at(x.end)]); return; } ts.forEachChild(x, look); };
  look(src); return all;
};
const all = JSON.parse(readFileSync(results, "utf8")), dir = root + "/src/__tests__/";
for (const path of new Set(all.filter((t) => t.state === "fail" || t.state === "does not load").map((t) => t.file))) {
  if (path.startsWith("seven/")) continue; const of = (levels[path] ??= {}), done = new Set();
  const now = lines(path, readFileSync(dir + path, "utf8")), was = lines(path, execFileSync("git", ["show", `${ref}:src/__tests__/${path}`], { cwd: root, encoding: "utf8", maxBuffer: 1e8 }));
  for (const t of all.filter((t) => t.file === path && t.state !== "pass" && t.state !== "skip")) {
    const i = now.findIndex(([from, to]) => t.line >= from && t.line <= to); if (i < 0 || !was[i]) { next.elsewhere++; console.log("elsewhere:", path, t.name?.slice(0, 80) ?? "", t.message?.slice(0, 140)); continue; }
    if (done.has(i)) continue; done.add(i); const line = was[i][0], to = of[line] === 9 ? "still wrong" : of[line] === 2 ? 9 : 2; next[to]++; if (to !== "still wrong") of[line] = to;
  }
}
writeFileSync(file, JSON.stringify(levels, null, 1)); console.log(next);
