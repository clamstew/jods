// Lists the functions of the blind apps (classes too: their methods), with tokens, to see what is written again and again.
import { createRequire } from "node:module"; import { readFileSync, readdirSync } from "node:fs"; import { join } from "node:path";
const here = import.meta.dirname, ts = createRequire(join(here, "../main/package.json"))("typescript"), count = (t) => (t.replace(/\/\*[^]*?\*\/|\/\/.*$/gm, "").match(/\w+|[^\w\s]/g) || []).length;
for (const a of readdirSync(join(here, "apps"))) { const text = readFileSync(join(here, "apps", a, "main.ts"), "utf8"), src = ts.createSourceFile("a.ts", text, 99, true), all = [];
  const add = (n, name, body) => { if (!/html`/.test(body.getText())) all.push([name, count(n.getText())]); };
  const visit = (n) => { if (ts.isFunctionDeclaration(n) || ts.isMethodDeclaration(n)) return add(n, n.name.getText(), n); if (ts.isVariableDeclaration(n) && n.initializer && ts.isArrowFunction(n.initializer)) return add(n, n.name.getText(), n.initializer); ts.forEachChild(n, visit); }; visit(src);
  console.log(a.padEnd(17), count(text), all.map(([n, c]) => n + " " + c).join(", ")); }
