// node api/run.mjs <variant> <file>: bundles the file with that variant's lib and runs it in Chrome. It prints what `window.result` (a promise) gives.
import { createRequire } from "node:module"; import { join, resolve, dirname } from "node:path"; import { fileURLToPath } from "node:url"; import { existsSync } from "node:fs";
process.env.TMPDIR = "/tmp";
const lab = join(dirname(fileURLToPath(import.meta.url)), ".."), mods = process.env.LAB_MODULES || "/tmp/jods-bench", need = createRequire(join(mods, "package.json")), src = join(lab, "../../src");
const { build } = need("esbuild"), { chromium } = need("playwright-core");
export const bundle = async (variant, input, opt = {}) => (await build({ ...input, bundle: true, format: "esm", target: "es2022", write: false, logLevel: "silent", define: { "process.env.NODE_ENV": JSON.stringify(process.env.MODE || "production"), "process.env.DEBUG": "undefined", "process.env.GITHUB_ACTIONS": "undefined" },
  plugins: [{ name: "lab", setup(b) { b.onResolve({ filter: /^lib$/ }, () => ({ path: join(lab, "v", variant, "lib.js") }));
    b.onResolve({ filter: /^jods(\/.*)?$/ }, (a) => { const own = join(lab, "v", variant, "jods", (a.path.slice(5) || "index") + ".js"); if (existsSync(own) && (!a.importer.includes("/lab/v/") || a.importer === join(lab, "v", variant, "lib.js"))) return { path: own };
      const p = a.path === "jods" ? join(src, "index.ts") : [join(src, a.path.slice(5), "index.ts"), join(src, a.path.slice(5) + ".ts")].find(existsSync); return p ? { path: p } : { errors: [{ text: `"./${a.path.slice(5)}" is not exported by jods` }] }; }); } }], ...opt })).outputFiles[0].text;
export const inPage = async (js, html = "<!doctype html><body></body>") => {
  const b = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium" });
  try { const p = await b.newPage(), errors = []; p.on("pageerror", (e) => errors.push(e.message)); p.on("console", (m) => /error|warning/.test(m.type()) && errors.push(m.text()));
    await p.route("https://lab.test/**", (r) => r.fulfill({ contentType: "text/html", body: html })); await p.goto("https://lab.test/"); await p.addScriptTag({ type: "module", content: js });
    await p.waitForTimeout(150); return { result: await p.evaluate(() => Promise.race([window.result, new Promise((r) => setTimeout(r, 20000, "timeout"))])), errors, page: await p.evaluate(() => document.body.innerHTML.slice(0, 600)) };
  } finally { await b.close(); }
};
if (process.argv[1].endsWith("run.mjs")) { const [variant, file] = process.argv.slice(2), { result, errors } = await inPage(await bundle(variant, { entryPoints: [resolve(file)] })); console.log(typeof result === "string" ? result : JSON.stringify(result, null, 1)); if (errors.length) console.log("errors:", errors.slice(0, 8)); }
