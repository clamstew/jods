// Makes the package "parts" (the package "short" and jods/form), and the folders for test 2.
import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { createRequire } from "node:module";
const here = import.meta.dirname, D = join(here, ".."), bench = join(D, "main/bench/agents");
const { build } = createRequire("/tmp/jods-bench/package.json")("esbuild");
const P = join(here, "pkg-parts");
cpSync(join(here, "pkg-short"), P, { recursive: true });
const common = { bundle: true, minify: true, format: "esm", target: "es2022", external: ["jods*"], legalComments: "none" };
await build({ ...common, entryPoints: [join(D, "protos/today/lib/html/index.ts")], outfile: join(P, "dist/html.js") });
await build({ ...common, entryPoints: [join(D, "protos/parts/lib/form.ts")], outfile: join(P, "dist/form.js"), plugins: [{ name: "h", setup(b) { b.onResolve({ filter: /html\/index$/ }, () => ({ path: "jods/html", external: true })); } }] });
const pkg = JSON.parse(readFileSync(join(P, "package.json"), "utf8"));
pkg.exports["./form"] = { types: "./dist/form.d.ts", default: "./dist/form.js" };
writeFileSync(join(P, "package.json"), JSON.stringify(pkg, null, 2));
const source = readFileSync(join(D, "protos/parts/lib/form.ts"), "utf8");
const part = (from, to) => source.slice(source.indexOf(from), source.indexOf(to));
writeFileSync(join(P, "dist/form.d.ts"), part("/** `[object", "/** Throw it") + `/** Throw it in \`send\` when the server says no: a text for the whole form, and texts for single fields. */
export declare class FormError extends Error {
  constructor(message: string, fields?: Check[]);
  readonly fields: Check[];
}

` + part("export interface Form<R>", "let count") + `export declare function form<R = void>(options: {
  /** All rules of the form. It runs again after each change. */
  check: () => Check[];
  /** Runs when everything is right. */
  send: () => R | Promise<R>;
  /** When does a message appear: when the field is left (normal), or only after \`send()\`? */
  show?: "leave" | "send";
}): Form<R>;
`);
const text = readFileSync(join(here, "form-guide.txt"), "utf8");
writeFileSync(join(P, "USAGE.md"), readFileSync(join(here, "pkg-short/USAGE.md"), "utf8") + "\n" + text);
const page = readFileSync(join(here, "pkg-short/AGENTS.d.ts"), "utf8");
writeFileSync(join(P, "AGENTS.d.ts"), page.replace(" * SAVE: `saved", " * A FORM WITH MESSAGES: `form({ check, send })` from `jods/form`, see USAGE.md\n *\n * SAVE: `saved"));
const list = [];
for (const [task, version] of [["expenses", "parts"], ["camp", "now"], ["camp", "parts"], ["orders", "now"], ["orders", "parts"]]) for (let i = 0; i < 2; i++) {
  const id = randomBytes(3).toString("hex"), f = `/srv/apps/${randomBytes(3).toString("hex")}/app-${id}`;
  mkdirSync(f, { recursive: true });
  cpSync(join(bench, "templates/shared"), f, { recursive: true });
  writeFileSync(join(f, "index.html"), readFileSync(join(f, "index.html"), "utf8").replace("MAIN", "main.ts"));
  const short = 'import { html, mount, store } from "jods/web";\n\nconst page = store({ title: "Hello" });\n\nmount("#app", () => html`<h1>${page.title}</h1>`);\n';
  writeFileSync(join(f, "src/main.ts"), version === "now" ? readFileSync(join(bench, "templates/jods/src/main.ts"), "utf8") : short);
  cpSync(join(bench, "tasks", task, "TASK.md"), join(f, "TASK.md"));
  cpSync(join(bench, "tasks", task, "files"), f, { recursive: true });
  cpSync(join(here, "pkg-" + version, "USAGE.md"), join(f, "GUIDE.md"));
  cpSync(join(here, "nm/node_modules"), join(f, "node_modules"), { recursive: true, verbatimSymlinks: true });
  cpSync(join(here, "pkg-" + version), join(f, "node_modules/jods"), { recursive: true });
  writeFileSync(join(f, "package.json"), JSON.stringify({ name: "app", private: true, type: "module", scripts: { dev: "vite", build: "vite build", check: "tsc" }, dependencies: { jods: "5.0.4" }, devDependencies: { typescript: "7.1.2", vite: "8.4.6" } }, null, 2));
  list.push({ id, task, version, folder: f });
}
writeFileSync(join(here, "runs2.json"), JSON.stringify(list, null, 1));
for (const r of list) console.log(r.id, r.task, r.version, r.folder);
