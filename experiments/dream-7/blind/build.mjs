import { createRequire } from "node:module"; const { build } = createRequire("/tmp/jods-bench/package.json")("esbuild");
const D = new URL("..", import.meta.url).pathname, out = D + "blind/pkg-short/dist/";
await build({ entryPoints: [D + "protos/today/lib/html/index.ts"], bundle: true, minify: true, format: "esm", target: "es2022", outfile: out + "html.js", external: ["jods*"], legalComments: "none" });
await build({ entryPoints: [D + "protos/today/lib/web.ts"], bundle: true, minify: true, format: "esm", target: "es2022", outfile: out + "web.js", external: ["jods*"], plugins: [{ name: "h", setup(b) { b.onResolve({ filter: /html\/index$/ }, () => ({ path: "jods/html", external: true })); } }], legalComments: "none" });
