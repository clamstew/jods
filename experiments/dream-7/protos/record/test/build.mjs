// Bundles the library for node: node test/build.mjs [out] [production|development]
import { createRequire } from "node:module";
import { join } from "node:path";
const { build } = createRequire("/tmp/jods-bench/package.json")("esbuild");
const lib = join(import.meta.dirname, "../lib");
export const bundle = (code, mode = "production", minify = false) =>
  build({ stdin: { contents: code, resolveDir: lib, loader: "ts" }, bundle: true, format: "esm", target: "es2022", write: false, minify, sourcemap: false, define: { "process.env.NODE_ENV": JSON.stringify(mode) }, conditions: [mode] }).then((r) => r.outputFiles[0].text);
export const load = async (code = `export * from "./state"; export * from "./log"; export * from "./history"; export * from "./save"; export * from "./sync"; export * from "./steady";`, mode) =>
  import("data:text/javascript;base64," + Buffer.from(broken(await bundle(code, mode))).toString("base64"));
/** For test/mutants.mjs: the library with one mistake in it. */
function broken(text) {
  if (!process.env.MUTANT) return text;
  const [from, to] = JSON.parse(process.env.MUTANT);
  if (text.split(from).length != 2) throw new Error("not found once: " + from);
  return text.replace(from, () => to);
}
