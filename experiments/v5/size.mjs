import { build } from "vite";
import { gzipSync } from "node:zlib";
const size = async (code) => {
  const id = "\0entry.ts";
  const out = await build({ configFile: false, logLevel: "error", define: { "process.env.NODE_ENV": '"production"' }, plugins: [{ name: "e", resolveId: (x) => (x.endsWith("entry.virtual") ? id : x.startsWith("./") ? new URL(x, import.meta.url).pathname : null), load: (x) => (x === id ? code : null) }], build: { write: false, minify: true, target: "es2022", lib: { entry: "entry.virtual", formats: ["es"], fileName: "x" } } });
  return gzipSync(out[0].output[0].code).length;
};
const core = 'export { store, snap, change, onChange, replace } from "./core.ts";';
const base = await size(core);
console.log("core".padEnd(16), base);
let all = core;
for (const [name, file] of [["undo", "undo"], ["save", "save"], ["sync", "sync"]]) {
  const line = `export { ${name} } from "./${file}.ts";`;
  console.log(`+ ${name}`.padEnd(16), (await size(core + line)) - base);
  all += line;
}
console.log("everything".padEnd(16), await size(all));
