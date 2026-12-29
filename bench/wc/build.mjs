// Builds the counter and the todo app of each library, in the same way: esbuild, minified, one file.
// Everything comes from npm in a pinned version, into a temporary folder outside of this repository.
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import { gzipSync } from "node:zlib";

const here = import.meta.dirname;
const root = join(here, "../..");
export const folder = join(tmpdir(), "jods-bench-wc");
export const need = createRequire(join(folder, "package.json"));

/** Where another library's version is raised, all of them are measured again: `node bench/wc/run.mjs`. */
export const packages = {
  lit: "3.3.3",
  "@lit-labs/signals": "0.3.0",
  "@microsoft/fast-element": "3.1.4",
  hybrids: "9.2.3",
  atomico: "2.2.0",
  "@stencil/core": "4.45.8",
  "@stencil/store": "2.2.5",
  "@lume/element": "0.17.1",
  "solid-js": "1.9.9",
  "web-component-base": "6.2.1",
  esbuild: "0.25.12",
  prettier: "3.6.2",
  "playwright-core": "1.57.0",
};

/** shares: how two elements that are not inside each other show the same data. store: is it in the package, or in one that belongs to it? */
export const libraries = {
  jods: { name: "jods", from: "jods", entry: "jods + jods/element + jods/html", shares: "store()", store: true },
  "jods-h": { name: "jods", from: "jods", entry: "jods + jods/element + jods/h, jods/list in the app", shares: "store()", store: true },
  lit: { name: "Lit", from: "lit", entry: "lit", shares: "by hand, with a controller", store: false },
  "lit-signals": { name: "Lit", from: "lit", entry: "lit + @lit-labs/signals", shares: "signals", store: true },
  fast: { name: "FAST Element", from: "@microsoft/fast-element", entry: "@microsoft/fast-element", shares: "@observable in a class", store: true },
  hybrids: { name: "Hybrids", from: "hybrids", entry: "hybrids", shares: "store", store: true },
  atomico: { name: "Atomico", from: "atomico", entry: "atomico", shares: "by hand, with a hook", store: false },
  stencil: { name: "Stencil", from: "@stencil/core", entry: "@stencil/core", shares: "by hand, with a @State in each", store: false },
  "stencil-store": { name: "Stencil", from: "@stencil/core", entry: "@stencil/core + @stencil/store", shares: "@stencil/store", store: true, not: { counter: "one component needs no store. See the row above" } },
  lume: { name: "Lume Element", from: "@lume/element", entry: "@lume/element + solid-js/html", shares: "Solid store and signals", store: true },
  "web-component-base": { name: "Web Component Base", from: "web-component-base", entry: "web-component-base", shares: "by hand, with a base class", store: false },
};
export const apps = ["counter", "todos"];

/** Installs everything. jods: a version from npm, or a folder with `dist` in it. Returns the versions. */
export function install(jods) {
  const local = existsSync(join(jods, "dist/index.js"));
  const wanted = { ...packages, ...(!local && { jods }) };
  const file = join(folder, "package.json");
  const text = JSON.stringify({ private: true, type: "module", dependencies: wanted });
  if (!existsSync(file) || readFileSync(file, "utf8") !== text) {
    rmSync(folder, { recursive: true, force: true });
    mkdirSync(folder, { recursive: true });
    writeFileSync(file, text);
    execFileSync("npm", ["install", "--no-audit", "--no-fund", "--legacy-peer-deps"], { cwd: folder, stdio: ["ignore", "ignore", "inherit"] });
  }
  if (local) {
    const to = join(folder, "node_modules/jods");
    rmSync(to, { recursive: true, force: true });
    mkdirSync(to);
    for (const part of ["package.json", "dist"]) cpSync(join(jods, part), join(to, part), { recursive: true });
  }
  return Object.fromEntries(["jods", ...Object.keys(packages)].map((name) => [name, JSON.parse(readFileSync(join(folder, "node_modules", name, "package.json"), "utf8")).version]));
}

/** Is there such an app? */
export const has = (library, app) => !libraries[library].not?.[app];

/** The files of one app. They are built from a copy: in this repository, "jods" is the repository itself. */
const sources = (library, app) => {
  const at = join(folder, "apps", library);
  cpSync(join(here, "apps", library), at, { recursive: true });
  const entry = readdirSync(at).find((name) => name.split(".")[0] === app);
  return statSync(join(at, entry)).isDirectory() ? readdirSync(join(at, entry)).map((name) => join(at, entry, name)) : [join(at, entry)];
};

/** Lines that are not empty and no comment, in the format that Prettier gives them without options. */
async function lines(files) {
  const { format } = need("prettier");
  let count = 0;
  for (const file of files) {
    const code = await format(readFileSync(file, "utf8"), { filepath: file });
    count += code.replace(/\/\*[\s\S]*?\*\//g, "").split("\n").filter((line) => line.trim() && !line.trim().startsWith("//")).length;
  }
  return count;
}

/** Stencil has its own compiler. It puts its runtime into the build. */
function stencil(app, files) {
  const at = join(folder, "stencil", app);
  rmSync(at, { recursive: true, force: true });
  mkdirSync(join(at, "src"), { recursive: true });
  for (const file of files) cpSync(file, join(at, "src", file.split("/").at(-1)));
  const names = files.filter((file) => extname(file) === ".tsx").map((file) => file.split("/").at(-1).slice(0, -4));
  writeFileSync(join(at, "src/index.ts"), app === "todos" ? 'export { load, toggleAll } from "./state";\n' : "export {};\n");
  writeFileSync(join(at, "package.json"), JSON.stringify({ name: app, private: true }));
  writeFileSync(join(at, "stencil.config.ts"), `export const config = { namespace: "${app}", sourceMap: false, outputTargets: [{ type: "dist-custom-elements", customElementsExportBehavior: "auto-define-custom-elements", externalRuntime: false, generateTypeDeclarations: false }] };\n`);
  writeFileSync(join(at, "tsconfig.json"), JSON.stringify({ compilerOptions: { allowSyntheticDefaultImports: true, experimentalDecorators: true, lib: ["dom", "es2022"], module: "esnext", moduleResolution: "node", target: "es2022", jsx: "react", jsxFactory: "h" }, include: ["src"] }));
  execFileSync(process.execPath, [join(folder, "node_modules/@stencil/core/bin/stencil"), "build"], { cwd: at, stdio: ["ignore", "pipe", "inherit"], env: { ...process.env, CI: "1" } });
  const entry = join(at, "entry.js");
  writeFileSync(entry, [...names.map((name) => `import "./dist/components/${name}.js";`), app === "todos" ? 'export { load, toggleAll } from "./dist/components/index.js";' : ""].join("\n"));
  return entry;
}

/** One app: { code, size, loc }. */
export async function build(library, app) {
  const { build } = need("esbuild");
  const files = sources(library, app);
  const entry = library.startsWith("stencil") ? stencil(app, files) : files[0];
  const { outputFiles } = await build({
    entryPoints: [entry], bundle: true, minify: true, format: "esm", target: "es2022", write: false, legalComments: "none",
    define: { "process.env.NODE_ENV": '"production"' }, jsx: "automatic", jsxImportSource: "atomico",
    tsconfigRaw: { compilerOptions: { experimentalDecorators: true, useDefineForClassFields: false } },
  });
  return { code: outputFiles[0].text, size: gzipSync(outputFiles[0].contents, { level: 9 }).length, loc: await lines(files) };
}

/** `--jods 6.1.0`, or `--jods .` for the build in this repository. Without it, the version in package.json. */
export const jods = () => {
  const at = process.argv.indexOf("--jods");
  return at < 0 ? JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version : process.argv[at + 1];
};
