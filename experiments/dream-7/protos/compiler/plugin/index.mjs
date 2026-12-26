// An optional esbuild plugin for jods. The same source runs without it.
//   templates: "string" | false    html`...` is parsed when the app is built
//   state: true | false            plain objects instead of proxies, if the whole app allows it
//   check: "error" | "warn" | false
import { createRequire } from "node:module";
import { readFileSync, realpathSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { root as main, ts, Unsure, partsOf, readTemplate, writeCode, writeTemplate } from "./templates.mjs";
import { compileState, typesLie } from "./state.mjs";
import { check } from "./check.mjs";
const here = join(import.meta.dirname, ".."), lib = join(here, "lib");
const MagicString = createRequire(join(main, "package.json"))("magic-string");

const ENTRIES = { jods: "index", "jods/element": "element", "jods/html": "html", "jods/batch": "batch", "jods/history": "history", "jods/persist/local": "persist-local", "jods/persist": "persist", "jods/persist/session": "persist-session", "jods/persist/indexeddb": "persist-indexeddb", "jods/persist/adapters": "persist-adapters", "jods/html/hydrate": "html-hydrate", "jods/h": "h", "jods/list": "list", "jods/sync": "sync", "jods/stream": "stream", "jods/i18n": "i18n", "jods/zod": "zod", "jods/react": "react", "jods/preact": "preact" };
const SOURCE = { jods: "index.ts", "jods/batch": "batch/index.ts", "jods/history": "history/index.ts", "jods/persist/local": "persist/local.ts" };

/** All files of the app, with types. Files of jods and of packages are in the program, but not in `files`. */
export function readApp(entries, extra = {}) {
  const options = { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, allowJs: true, checkJs: false, strict: true, noEmit: true, skipLibCheck: true, allowImportingTsExtensions: true, types: [], lib: ["lib.es2023.d.ts", "lib.dom.d.ts", "lib.dom.iterable.d.ts"], baseUrl: main, paths: Object.fromEntries(Object.entries(ENTRIES).map(([k, v]) => [k, [`dist/${v}.d.ts`]])), jsx: ts.JsxEmit.Preserve, ...extra };
  const program = ts.createProgram(entries, options, undefined, readApp.last);
  readApp.last = program;
  const files = program.getSourceFiles().filter((f) => !f.isDeclarationFile && !f.fileName.includes("/node_modules/") && !f.fileName.startsWith(main + "/dist"));
  return { program, checker: program.getTypeChecker(), files };
}
/** Is this name imported from jods? Gives "jods/html:html" or undefined. */
export function origin(checker, id) {
  let s = ts.isIdentifier(id) && checker.getSymbolAtLocation(id);
  if (!s) return;
  const d = s.declarations?.find((d) => ts.isImportSpecifier(d));
  if (!d) return;
  const from = d.parent.parent.parent.moduleSpecifier.text;
  if (/^jods(\/|$)/.test(from)) return from + ":" + (d.propertyName ?? d.name).text;
}
export const where = (node) => {
  const sf = node.getSourceFile(), { line, character } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
  return { file: sf.fileName, line: line + 1, column: character + 1 };
};
/** All html`...` of a file, and other uses of `html`, which the compiler cannot follow. */
export function templatesOf(checker, sf) {
  const found = [], odd = [];
  const visit = (n) => {
    if (ts.isTaggedTemplateExpression(n) && /^jods\/html(\/hydrate)?:html$/.test(origin(checker, n.tag) || "")) {
      found.push(n);
      return void partsOf(n).values.forEach(visit);
    }
    if (ts.isImportDeclaration(n)) return;
    if (ts.isIdentifier(n) && origin(checker, n) === "jods/html:html") odd.push(n);
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return { found, odd };
}

export function compile(entries, { templates = "string", state = true, check: checks = false, whitespace = "collapse" } = {}) {
  const app = readApp(entries), { checker, files } = app, notes = [], out = new Map(files.map((f) => [f.fileName, new MagicString(f.text)]));
  const all = files.map((sf) => ({ sf, ...templatesOf(checker, sf) }));
  const has = { svg: false, keys: false, inner: false, multi: false, field: false, upper: false, up: false, nodes: false, submit: false, value: false, checked: false };
  const problems = checks ? check(app, all, { origin, where }) : [];
  let plain = false, need = { deps: new Map() };
  if (state) {
    try { need = compileState(app, all, out, { origin }); plain = true; Object.assign(has, need, { deps: need.deps.size > 0 }); }
    catch (e) { if (!(e instanceof Unsure)) throw e; notes.push({ about: "state", text: "keeps the Proxy: " + e.message, at: e.node && where(e.node) }); out.forEach((_, k) => out.set(k, new MagicString(files.find((f) => f.fileName === k).text))); }
  }
  let compiled = false;
  if (templates) {
    try {
      const used = new Set(), code = new Map();
      let id = 0;
      const kinds = (v) => (!typesLie(app) && onlyText(checker.getTypeAtLocation(v)) ? "text" : "any");
      for (const { sf, found, odd } of all) {
        if (odd[0]) throw new Unsure("`html` is used without a template behind it", odd[0]);
        for (const t of found) {
          let tpl;
          try {
            if (templates === "code") {
              const made = writeCode(t, out.get(sf.fileName), sf, "$" + ++id, kinds, { whitespace, more: need.deps.get(t) });
              tpl = made.tpl;
              if (!code.has(sf)) code.set(sf, { lines: [], uses: new Set() });
              code.get(sf).lines.push(made.code);
              made.uses.forEach((u) => code.get(sf).uses.add(u));
            } else tpl = writeTemplate(t, out.get(sf.fileName), sf, used, { whitespace, more: need.deps.get(t) });
          }
          catch (e) { if (e instanceof Unsure) e.node ??= t; throw e; }
          look(tpl, t, checker, has);
        }
      }
      if (all.some(({ sf }) => /import\s*{[^}]*\brender\b[^}]*}\s*from\s*["']jods\/html/.test(sf.text))) has.svg = true; // into an <svg>?
      for (const [sf, { lines, uses }] of code) out.get(sf.fileName).prepend(`import { ${[...uses].join(", ")} } from "jods/html";\n${lines.join("\n")}\n`);
      compiled = true;
    } catch (e) {
      if (!(e instanceof Unsure)) throw e;
      notes.push({ about: "templates", text: "keeps the parser: " + e.message, at: e.node && where(e.node) });
      out.forEach((_, k) => out.set(k, new MagicString(files.find((f) => f.fileName === k).text)));
      plain = false; // the drawing without proxies is part of the compiled templates
    }
  }
  return { out, has, plain, compiled, notes, problems, files };
}
/** What do the templates of the app need? The rest of the runtime is left out. */
function look(tpl, tagged, checker, has) {
  const { values } = partsOf(tagged);
  if (/<(svg|math)\b/i.test(tpl.markup)) has.svg = true;
  if (tpl.key >= 0) has.keys = true;
  if (/<\w+-/.test(tpl.markup)) has.up = true;
  tpl.holes.forEach((h, i) => {
    if (h.kind === "key" && i !== tpl.key) has.inner = true;
    if (h.name && /[A-Z]/.test(h.name)) has.upper = true;
    if (h.kind === "attribute" && !h.one) has.multi = true;
    if (h.kind === "attribute" && h.name === "value") has.field = has.value = true;
    if (h.kind === "property" && h.name === "value") has.value = true;
    if (h.kind === "boolean" && /^(checked|selected)$/.test(h.name)) has.checked = true;
    if (h.kind === "event" && h.name === "submit") has.submit = true;
    if (h.kind === "content" && mayBeNode(checker, checker.getTypeAtLocation(values[i]))) has.nodes = true;
  });
}
/** Only texts, numbers and nothing: no list, no template, no element. */
const onlyText = (type) => (type.isUnion() ? type.types.every(onlyText) : !!(type.flags & (ts.TypeFlags.StringLike | ts.TypeFlags.NumberLike | ts.TypeFlags.BooleanLike | ts.TypeFlags.Null | ts.TypeFlags.Undefined | ts.TypeFlags.Void)));
function mayBeNode(checker, type, depth = 0) {
  if (depth > 6 || type.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown | ts.TypeFlags.TypeParameter | ts.TypeFlags.NonPrimitive)) return true;
  if (type.isUnion()) return type.types.some((t) => mayBeNode(checker, t, depth + 1));
  if (!(type.flags & ts.TypeFlags.Object)) return false;
  const item = checker.getIndexTypeOfType(type, ts.IndexKind.Number);
  if (item && (checker.isArrayType(type) || checker.isTupleType(type))) return mayBeNode(checker, item, depth + 1);
  if (type.getProperty("nodeType")) return true;
  return !type.getProperty("strings"); // the result of html`...`
}

export default function jods(options = {}) {
  return { name: "jods", setup(build) {
    let result, failed;
    build.onStart(() => {
      const entries = [build.initialOptions.entryPoints].flat().map((e) => realpathSync(resolve(typeof e === "string" ? e : e.in ?? e)));
      result = compile(entries, options);
      options.seen?.(result);
      const say = (p, more = {}) => ({ text: p.text, detail: p.rule, location: p.at && { file: p.at.file, line: p.at.line, column: p.at.column - 1, lineText: result.files.find((f) => f.fileName === p.at.file)?.text.split("\n")[p.at.line - 1] }, ...more });
      if (options.verbose) for (const n of result.notes) console.log(`[jods] ${n.about} ${n.text}${n.at ? ` (${n.at.file.split("/").slice(-2).join("/")}:${n.at.line})` : ""}`);
      const list = result.problems.map((p) => say(p));
      return options.check === "warn" ? { warnings: list } : { errors: list };
    });
    build.onResolve({ filter: /^jods(\/|$)/ }, ({ path, importer }) => {
      if (path === "jods/html" && result.compiled) return { path: join(lib, options.templates === "code" ? "html-code.ts" : "html.ts"), sideEffects: false };
      if (path === "jods/element" && result.plain) return { path: join(lib, "element.ts"), sideEffects: false };
      if (result.plain && path === "jods") return { path: join(lib, "state.ts"), sideEffects: false };
      if (result.plain && SOURCE[path]) return { path: join(main, "src", SOURCE[path]), sideEffects: false };
      if (ENTRIES[path]) return { path: join(main, "dist", ENTRIES[path] + ".js"), sideEffects: false };
    });
    // jods/history and the others are the same source, on a small engine without proxies
    build.onResolve({ filter: /core\/store\/engine$|core\/computed-value$/ }, ({ importer }) => (result.plain && importer.startsWith(join(main, "src")) ? { path: join(lib, "state.ts"), sideEffects: false } : undefined));
    build.onResolve({ filter: /^jods-src\// }, ({ path }) => ({ path: join(main, "src", path.slice(9) + ".ts"), sideEffects: false }));
    build.onResolve({ filter: /^jods-state$/ }, () => ({ path: join(lib, "state.ts"), sideEffects: false }));
    build.onLoad({ filter: /\.[cm]?[jt]sx?$/ }, ({ path }) => {
      if (path.includes("/node_modules/")) return;
      const loader = extname(path).slice(1).replace(/^[cm]/, "");
      if (path === join(lib, "html.ts") || path === join(lib, "html-code.ts")) return { contents: readFileSync(path, "utf8").replace(/declare const HAS[^\n]*\n/, "").replace(/\bHAS\.(\w+)/g, (_, k) => String(!!result.has[k])).replace("declare const PLAIN: boolean;\n", "").replace(/\bPLAIN\b/g, String(result.plain)), loader: "ts" };
      if (path === join(lib, "state.ts") || path === join(lib, "element.ts")) return { contents: readFileSync(path, "utf8").replace(/declare const HAS[^\n]*\n/, "").replace(/\bHAS\.(\w+)/g, (_, k) => String(!!result.has[k])), loader: "ts" };
      const out = result.out.get(path);
      if (out) return { contents: out.toString() + (build.initialOptions.sourcemap ? "\n//# sourceMappingURL=" + out.generateMap({ hires: true, source: path, includeContent: true }).toUrl() : ""), loader };
      // Never let a file through that nobody looked at: it would need the parser or the Proxy
      if (!path.startsWith(main) && !path.startsWith(lib) && /["']jods(\/|["'])/.test(readFileSync(path, "utf8"))) return { errors: [{ text: `The jods plugin did not see this file: ${path}` }] };
    });
  } };
}
