// node scripts/trial/each-statement.mjs: lets the old tests check the version with one clock. CHANGES FILES HERE, so use a copy of the folder.
// After each statement of a test it gets the moment it would have after an `await`: who listens is asked. In an open batch not.
// The tests also get back what the trial takes away from a store: subscribe() and getState(). Then: npx vitest run
import { readFileSync, writeFileSync, readdirSync } from "node:fs"; import { createRequire } from "node:module"; const ts = createRequire(import.meta.url)("typescript"), N = process.cwd();
writeFileSync(N + "/src/batch/index.ts", `const g = globalThis as any;
export const beginBatch = (_store?: any): void => { g.hold = (g.hold || 0) + 1; };
export const commitBatch = (): void => { if (g.hold && !--g.hold) g.FLUSH?.(); };
export const isBatchActive = () => !!g.hold;
export const batch = <R>(_store: any, fn: () => R): R => { beginBatch(); try { return fn(); } finally { commitBatch(); } };
`);
let t = readFileSync(N + "/src/test/setup.ts", "utf8"); const cut = t.indexOf("// CLOCK=sync"); t = (cut < 0 ? t : t.slice(0, cut)) + `import { flush } from "../core/store/engine";
(globalThis as any).FLUSH = () => { if (!(globalThis as any).hold) flush(); };
import { beforeEach } from "vitest"; beforeEach(() => void ((globalThis as any).hold = 0));
`; writeFileSync(N + "/src/test/setup.ts", t);
const E = N + "/src/core/store/engine.ts"; let e = readFileSync(E, "utf8"); const json = e.split("\n").find((l) => l.includes('k === "toJSON"')); if (!json) throw new Error("this is not the version with one clock");
writeFileSync(E, e.replace(json, () => json + `
    if (k === "getState" && this.s.x === this && !(k in o)) return () => stateOf(this.s);
    if (k === "subscribe" && this.s.x === this && !(k in o)) return (f: any, o: any) => subscribe(this.s, f, o?.skipInitialCall);`));
let files = 0, places = 0;
for (const f of readdirSync(N + "/src/__tests__", { recursive: true })) {
  if (!/\.tsx?$/.test(f)) continue; const p = `${N}/src/__tests__/${f}`, text = readFileSync(p, "utf8"), src = ts.createSourceFile(f, text, ts.ScriptTarget.Latest, true, f.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS), add = [];
  const list = (all) => all.forEach((s) => { if (ts.isExpressionStatement(s) || ts.isVariableStatement(s)) if (!ts.isSourceFile(s.parent)) add.push([s.end, ` (globalThis as any).FLUSH?.();`]); });
  const look = (x) => { if (ts.isBlock(x) || ts.isCaseOrDefaultClause(x)) list(x.statements);
    if (ts.isForStatement(x) || ts.isForOfStatement(x) || ts.isForInStatement(x) || ts.isWhileStatement(x)) if (ts.isExpressionStatement(x.statement)) add.push([x.statement.getStart(), "{ "], [x.statement.end, ` (globalThis as any).FLUSH?.(); }`]);
    if (ts.isIfStatement(x)) for (const y of [x.thenStatement, x.elseStatement]) if (y && ts.isExpressionStatement(y)) add.push([y.getStart(), "{ "], [y.end, ` (globalThis as any).FLUSH?.(); }`]);
    ts.forEachChild(x, look); };
  look(src); if (!add.length) continue; files++; places += add.length; let out = text; for (const [at, s] of add.sort((a, b) => b[0] - a[0])) out = out.slice(0, at) + s + out.slice(at); writeFileSync(p, out);
}
console.log(files, "test files,", places, "places");
