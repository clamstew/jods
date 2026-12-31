// Installs each library in a folder of its own, outside of this repository, and makes one file of each page: minified, for production
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { basename, extname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";

const here = import.meta.dirname, root = resolve(here, "../../../..");
/** Another folder: WORK=… */
export const work = process.env.WORK || join(tmpdir(), "jods-compare-others");
const need = (folder) => createRequire(join(work, folder, "package.json"));
/** Vite and Playwright, from the package.json next to this file. */
export const tool = (name) => import(pathToFileURL(need("").resolve(name)).href);

/** [name in the table, folder of the page, folder of its packages if that is another one] */
export const apps = [
  ["jods 7", "jods", "jods-7"],
  ["jods 7, element per row", "jods-rows", "jods-7"],
  ["jods 6.2.1", "jods"],
  ["Preact with signals", "preact-signals"],
  ["Solid 2", "solid"],
  ["Solid 1", "solid-1"],
  ["Svelte 5", "svelte"],
  ["Vue 3.5", "vue"],
  ["Vue 3.6 rc, Vapor", "vue-vapor"],
  ["Lit", "lit"],
  ["React 19, memo", "react"],
  ["By hand", "by-hand"],
];

/** What is there already stays. other: one more folder with a build of jods. */
export function install(other) {
  for (const folder of ["", ...apps.map((app) => app[1])]) {
    const from = resolve(here, folder, "package.json"), to = join(work, folder), done = join(to, "done.json");
    const wanted = existsSync(from) && readFileSync(from, "utf8");
    if (!wanted || (existsSync(done) && readFileSync(done, "utf8") === wanted)) continue;
    rmSync(join(to, "node_modules"), { recursive: true, force: true });
    mkdirSync(to, { recursive: true });
    writeFileSync(join(to, "package.json"), wanted);
    execFileSync("npm", ["install", "--prefix", ".", "--no-audit", "--no-fund"], { cwd: to, stdio: ["ignore", "ignore", "inherit"] });
    writeFileSync(done, wanted);
  }
  // The files of this repository that would be published
  for (const [folder, from] of [["jods-7", root], ...(other ? [["jods-other", resolve(other)]] : [])]) {
    if (!existsSync(join(from, "dist/index.js"))) throw Error(`There is no ${from}/dist. Run \`pnpm build\` there first`);
    const to = join(work, folder, "node_modules/jods");
    rmSync(to, { recursive: true, force: true });
    for (const part of ["package.json", "dist"]) cpSync(join(from, part), join(to, part), { recursive: true });
    writeFileSync(join(work, folder, "package.json"), '{ "private": true, "type": "module" }');
  }
}

/** The compiler of each library that has one, called as its own plugin for Vite calls it for production. */
const compiler = (packages) => {
  const from = need(packages), babel = (options) => (code) => from("@babel/core").transformSync(code, { babelrc: false, configFile: false, ...options }).code;
  const compile = {
    solid: () => babel({ plugins: [from("@solidjs/babel-plugin")] }),
    "solid-1": () => babel({ presets: [from("babel-preset-solid")] }),
    svelte: () => (code, filename) => from("svelte/compiler").compile(code, { filename, generate: "client", dev: false }).js.code,
    vue: () => (code, filename) => from("vue/compiler-sfc").compileScript(from("vue/compiler-sfc").parse(code, { filename }).descriptor, { id: "app", inlineTemplate: true, isProd: true }).content,
  };
  const own = (compile[packages] ?? compile[packages.split("-")[0]])?.();
  return { name: "compiler", enforce: "pre", transform: (code, id) => (own && extname(id) !== ".js" && !id.includes("node_modules") ? { code: own(code, id), map: null } : undefined) };
};

/** The page's JavaScript, its size, and how many lines somebody wrote for it. */
export async function build([, path, packages = path]) {
  const folder = basename(path), from = join(work, packages, "src", folder);
  // From there it does not find the packages of this repository
  rmSync(from, { recursive: true, force: true });
  cpSync(resolve(here, path), from, { recursive: true });
  const files = readdirSync(from).filter((file) => file !== "package.json");
  const { output } = await (await tool("vite")).build({
    root: from, configFile: false, logLevel: "error", plugins: [compiler(packages)],
    oxc: { jsx: { runtime: "automatic", importSource: packages.split("-")[0] } },
    // The flags of Vue leave out what this page does not use, as its docs say
    define: { __VUE_OPTIONS_API__: "false", __VUE_PROD_DEVTOOLS__: "false", __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: "false" },
    build: { write: false, target: "es2022", modulePreload: false, rollupOptions: { input: join(from, files.find((file) => file.startsWith("main."))) } },
  });
  if (output.length !== 1) throw Error(`${folder}: more than one file`);
  const script = output[0].code;
  const lines = files.flatMap((file) => readFileSync(join(from, file), "utf8").split("\n")).filter((line) => line.trim() && !/^\s*(\/\/|<!--)/.test(line)).length;
  return { script, minified: Buffer.byteLength(script), gzip: gzipSync(script, { level: 9 }).length, lines };
}
