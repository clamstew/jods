// Programs that try to change a store behind the back of the compiler. It has to show the change, or to keep the Proxy.
import { createRequire } from "node:module"; import { mkdtempSync, rmSync, writeFileSync } from "node:fs"; import { join } from "node:path"; import jods from "./plugin/index.mjs"; import { page } from "./dom.mjs";
const { build } = createRequire("/tmp/jods-bench/package.json")("esbuild"), dir = mkdtempSync(join(import.meta.dirname, "tmp-adv-"));
const head = `import { computed, store } from "jods"; import { JodsElement } from "jods/element"; import { html } from "jods/html";
type Row = { n: number; name: string; opts: RequestInit }; class Point { x = 0; y = 0; move() { this.x++; } }
const row = (n: number): Row => ({ n, name: "r" + n, opts: { method: "GET" } });
const s = store({ a: 1, list: [row(1), row(2)], map: {} as Record<string, number>, p: { x: 1, y: 1 } as { x: number; y: number }, words: ["a"], deep: { b: { c: [1, 2] } } });
class A extends JodsElement { render() { return html\`\${s.a} \${s.list.map((x) => html\`<i key=\${x.n}>\${x.name} \${x.n} \${x.opts.method}</i>\`)} \${JSON.stringify(s.map)} \${s.p.x},\${s.p.y} \${s.words.join()} \${s.deep.b.c.join()}\`; } } A.define("x-a"); document.querySelector("#app")!.append(document.createElement("x-a"));
`;
const cases = {
  "alias of an alias": "const { list } = s; const [first] = list; const same = first; same.name = 'new';",
  "a plain object as a class": "const f = (p: { x: number; y: number; move?: any }) => { p.x = 5; }; f(s.p);",
  "typed as a class of the app": "function f(p: Point) { p.x = 7; } f(s.p as Point);",
  "an interface of the browser": "const o: RequestInit = s.list[0].opts; o.method = 'POST';",
  "push taken out": "const { push } = s.words; push.call(s.words, 'z');",
  "push as a value": "const add = s.words.push; add.apply(s.words, ['z']);",
  "Array.prototype": "Array.prototype.push.call(s.words, 'z');",
  "Reflect.set": "Reflect.set(s, 'a', 9);", "defineProperty": "Object.defineProperty(s, 'a', { value: 9, enumerable: true });",
  "assign into an inner object": "Object.assign(s.list[1], { name: 'x', n: 8 });",
  "swap": "[s.list[0], s.list[1]] = [s.list[1], s.list[0]];", "destructuring into it": "({ a: s.a, b: s.p.x } = { a: 4, b: 6 });", "array pattern with rest": "[s.a, ...s.words] = [3, 'q', 'w'] as any;",
  "computed key": "const k = 'a' as const; s[k] = 8; const name = String('map') as 'map'; s[name]['q'] = 1;",
  "delete": "s.map.q = 1; delete s.map.q; s.map.z = 2;", "logical assignment": "s.map.q ??= 4; s.a &&= 0;", "a loop head": "for (s.a = 0; s.a < 3; s.a++);", "for of into it": "for (s.a of [4, 5]);",
  "through a Map": "const m = new Map([['r', s.list[0]]]); m.get('r')!.name = 'm';", "through a closure": "const set = ((x: Row) => (v: string) => { x.name = v; })(s.list[0]); set('c');",
  "through generic code": "function set<T, K extends keyof T>(o: T, k: K, v: T[K]) { o[k] = v; } set(s, 'a', 6); set(s.p, 'y', 3);",
  "through any": "const x: any = s; x.list[0].name = 'any'; x.words.push('any'); x['a']++;", "in a promise": "Promise.resolve(s.list[0]).then((x) => { x.name = 'later'; });", "in a getter and a setter": "const o = { get v() { return s.a; }, set v(x) { s.a = x; } }; o.v = 12; o.v++;",
  "sort in place, fresh copy": "s.deep.b.c.sort((a, b) => b - a); [...s.words].sort();", "length": "s.words.length = 0;", "fill and copyWithin": "s.deep.b.c.fill(4); s.words.push('1', '2'); s.words.copyWithin(0, 1);",
  "a local list that becomes state": "const all = [9]; s.deep.b.c = all; queueMicrotask(() => setTimeout(() => all.push(10)));", "a local object that becomes state": "const r = row(5); s.list.push(r); setTimeout(() => { r.name = 'after'; });",
  "a class with a store object": "class Box { constructor(public r: Row) {} go() { this.r.name = 'box'; } } new Box(s.list[0]).go();", "iterator": "s.list.forEach(function (x) { x.n *= 2; }); s.list.some((x) => ((x.name += '!'), false));",
  "JSON reviver and toString": "const x = { toString() { s.a = 77; return 'k'; } }; void `${x}`;", "a tagged template": "const tag = (t: TemplateStringsArray, x: Row) => { x.name = t[0]; }; tag`tagged${s.list[0]}`;", "comma and void": "void (s.a++, s.p.x--);", "optional": "s.list.find((x) => x.n === 2)?.opts && (s.list.find((x) => x.n === 2)!.opts.method = 'PUT'); s?.list?.pop?.();", "nested assignment": "s.a = s.p.x = s.p.y = 3;", "string key with quotes": "s.map['it\\'s \"q\"'] = 1;",
  "map with index write": "s.list.map((x, i) => (s.list[i] = { ...x, name: 'm' + i }));", "write in a default parameter": "((v = (s.a = 41)) => v)();", "write in a class field": "class T { v = (s.a = 42); } new T();", "generator": "function* g() { s.a = 43; yield 1; } [...g()];",
};
// The same in JavaScript, where TypeScript only guesses: [] is never[], null is null.
const js = `import { computed, store } from "jods"; import { JodsElement } from "jods/element"; import { html } from "jods/html";
const s = store({ rows: [], one: null, map: {}, text: "", when: new Date(0) }), names = computed(() => s.rows.map((r) => r.name).join());
class A extends JodsElement { render() { return html\`\${s.rows.map((x) => html\`<i key=\${x.n}>\${x.name}</i>\`)} \${names()} \${s.one?.name} \${JSON.stringify(s.map)} \${s.text.a ?? s.text} \${s.when.a}\`; } } A.define("x-a"); document.querySelector("#app").append(document.createElement("x-a"));
s.rows = [{ n: 1, name: "a" }, { n: 2, name: "b" }]; s.one = { name: "one" };
`;
const inJs = { "find in never[]": "s.rows.find((r) => r.n === 1).name += '!';", "by index": "s.rows[1].name = 'x';", "null that became an object": "s.one.name = 'two';", "a text that became an object": "s.text = { a: 1 }; const t = s.text; t.a = 2;", "a date that became an object": "s.when = { a: 1 }; s.when.a = 3;", "push": "s.rows.push({ n: 3, name: 'c' });", "sort": "s.rows.sort((a, b) => b.n - a.n);", "null that became a list": "s.one = []; s.one.push(4); s.one.name = 'list';", "through a function": "function up(r) { r.name = r.name.toUpperCase(); } s.rows.forEach(up);", "new key": "s.map.k = 1; s.map['l'] = { m: 1 }; s.map.l.m++;", "destructured": "const [first, { name }] = s.rows; first.name = name;", "in a class": "class R { rename(r) { r.name = 'R'; } } new R().rename(s.rows[0]);" };
for (const k in inJs) cases["js: " + k] = inJs[k];
let shown = 0, proxy = 0, wrong = 0;
for (const [name, code] of Object.entries(cases)) for (const templates of ["string", "code"]) {
  const isJs = name.startsWith("js: "), file = join(dir, isJs ? "b.js" : "a.ts"); writeFileSync(file, isJs ? js + `window.go = () => { ${code} };` : head + `(window as any).go = () => { ${code} };`);
  let info; const make = async (o) => (await build({ entryPoints: [file], bundle: true, format: "esm", write: false, logLevel: "silent", define: { "process.env.NODE_ENV": '"production"' }, conditions: ["production"], plugins: [jods({ ...o, seen: (r) => (info = r) })] })).outputFiles[0].text;
  const pages = [page(await make({ templates: false, state: false })), page(await make({ templates }))];
  for (const p of pages) { await 0; try { p.window.go(); } catch (e) { p.errors.push(e); } } await new Promise((r) => setTimeout(r, 25));
  const [x, y] = pages.map((p) => p.document.querySelector("#app").textContent.replace(/\s+/g, " ")), ok = x === y; if (!ok) wrong++; else info.plain ? shown++ : proxy++;
  if (!ok || (!info.plain && templates === "string")) console.log((ok ? "ok, keeps the Proxy: " : "WRONG ") + name + (ok ? "  (" + info.notes[0]?.text + ")" : `\n   proxy ${x}\n   plain ${y}`), pages.map((p) => p.errors.map((e) => String(e?.stack || e).slice(0, 200))).flat());
  pages.forEach((p) => p.close());
}
console.log({ programs: Object.keys(cases).length, "shown right without a proxy": shown / 2, "kept the Proxy": proxy / 2, wrong });
rmSync(dir, { recursive: true, force: true }); process.exit();
