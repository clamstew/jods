import { build } from "esbuild";
const dev = process.argv[2] !== "prod";
const root = new URL("./app/", import.meta.url).pathname;
await build({ entryPoints: [root + (process.argv[3] ?? "ui.js")], bundle: true, format: "esm", outfile: root + "public/plan.js", conditions: dev ? ["development"] : [], sourcemap: "inline",
  footer: { js: process.argv[2] === "prod" ? "" : "" } });
