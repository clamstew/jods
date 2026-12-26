import { createRequire } from "node:module"; import { gzipSync } from "node:zlib";
const { buildSync } = createRequire("/tmp/jods-bench/package.json")("esbuild"); process.chdir(new URL("..", import.meta.url).pathname);
const size = (o) => { const c = buildSync({ bundle: true, minify: true, format: "esm", target: "es2022", write: false, define: { "process.env.NODE_ENV": '"production"' }, alias: { plain: "./lib/index.ts" }, legalComments: "none", ...o }).outputFiles[0].contents; return `${c.length} B, gzip ${gzipSync(c, { level: 9 }).length} B`; };
for (const names of ["html, show", "html, show, bind", "html, show, bind, memo", "html, show, bind, keep", "html, show, bind, keep, memo, draw"]) console.log(names.padEnd(36), size({ stdin: { contents: `import { ${names} } from "plain"; console.log(${names})`, resolveDir: ".", loader: "ts" } }));
for (const app of ["counter", "packing", "orders", "timers"]) console.log(app.padEnd(36), size({ entryPoints: [`apps/${app}/main.ts`] }));
