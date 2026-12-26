import { createRequire } from "node:module"; import { readFileSync } from "node:fs"; import { gzipSync } from "node:zlib"; import { join } from "node:path";
const D = "/tmp/claude-0/s/136392346579/scratchpad/dream", { build } = createRequire("/tmp/jods-bench/package.json")("esbuild");
const conf = JSON.parse(readFileSync(D + "/protos/base-jods/yard.json", "utf8")); const alias = Object.fromEntries(Object.entries(conf.alias).map(([k, v]) => [k, join(D, "protos/base-jods", v)]));
const names = process.argv.slice(2); const re = names.length ? new RegExp("^(" + names.join("|") + ")$") : undefined;
const go = async (app, m, target = "es2022") => gzipSync((await build({ entryPoints: [`${D}/protos/base-jods/apps/${app}/main.ts`], bundle: true, minify: true, format: "esm", target, write: false, alias, define: { "process.env.NODE_ENV": '"production"' }, conditions: ["production"], legalComments: "none", logLevel: "error", ...(m ? { mangleProps: m } : {}) })).outputFiles[0].contents, { level: 9 }).length;
for (const a of ["counter", "packing", "orders", "timers"]) console.log(a.padEnd(8), await go(a), re ? await go(a, re) : "");
