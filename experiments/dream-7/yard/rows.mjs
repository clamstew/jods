// rows.mjs <rounds> <bundle.js> [index.html]: the table of bench/page, next to Preact and jods main in the same run
import { readFileSync, writeFileSync } from "node:fs"; import { join } from "node:path";
const main = join(import.meta.dirname, "../main");
const { versions } = await import(join(main, "bench/page/rows.mjs")); const { runPages } = await import(join(main, "bench/page/run.mjs"));
const [rounds, file, html] = process.argv.slice(2);
versions.idea = (html ? `document.body.insertAdjacentHTML("beforeend", ${JSON.stringify(readFileSync(html, "utf8").replace(/^[^]*<body[^>]*>|<\/body>[^]*$/g, ""))});\n` : "") + readFileSync(file, "utf8");
versions["jods main"] = versions.jods.replaceAll('"jods', '"jods-main');
const { results, kilobytes } = await runPages(Number(rounds), ["idea", "Preact", "jods main"]);
const of = (n) => ({ ms: Object.fromEntries(Object.entries(results[n]).map(([k, v]) => [k, v.ms])), kB: kilobytes[n].script });
console.log(JSON.stringify({ ...of("idea"), control: of("Preact"), jods: of("jods main") }));
