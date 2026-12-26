// Variants of the 1,000 rows in one run: node demo/speed.mjs <rounds>
import { readFileSync } from "node:fs"; import { join } from "node:path"; import { bundle } from "./browser.mjs";
const main = join(import.meta.dirname, "../../../main"), protos = join(import.meta.dirname, "../..");
const { versions } = await import(join(main, "bench/page/rows.mjs")); const { runPages } = await import(join(main, "bench/page/run.mjs"));
const html = readFileSync(join(protos, "htmlfirst/apps/rows/index.html"), "utf8").replace(/^[^]*<body[^>]*>|<\/body>[^]*$/g, "");
const js = await bundle(join(protos, "htmlfirst/apps/rows/main.js"));
const put = (html) => `document.body.insertAdjacentHTML("beforeend", ${JSON.stringify(html)});\n` + js;
versions["html first"] = put(html); versions["html first, no spaces"] = put(html.replace(/>\s+</g, "><")); versions["lit"] = await bundle(join(protos, "base-lit-html/apps/rows/main.js"), false, { alias: {} }); versions["jods main"] = versions.jods.replaceAll('"jods', '"jods-main');
const { results, kilobytes } = await runPages(Number(process.argv[2] ?? 5), ["html first", "html first, no spaces", "lit", "jods main"]);
console.log(Object.entries(results).map(([n, r], i) => (i ? "" : "".padEnd(24) + Object.keys(r).map((k) => k.padStart(8)).join("") + "\n") + n.padEnd(24) + Object.values(r).map((v) => v.ms.toFixed(1).padStart(8)).join("") + String(kilobytes[n].script).padStart(8) + " kB").join("\n"));
