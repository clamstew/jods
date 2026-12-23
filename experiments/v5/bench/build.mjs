// node bench/build.mjs <out>: one minified file with everything in this sketch
import { build } from "vite";
const id = "\0entry";
const code = ["core", "view", "undo", "save", "sync"].map((f) => `export * from "./${f}.ts";`).join("\n");
await build({ configFile: false, logLevel: "error", define: { "process.env.NODE_ENV": '"production"' }, plugins: [{ name: "e", resolveId: (x) => (x.endsWith("entry.virtual") ? id : x.startsWith("./") ? new URL("." + x, import.meta.url).pathname : null), load: (x) => (x === id ? code : null) }], build: { outDir: process.argv[2], minify: true, target: "es2022", lib: { entry: "entry.virtual", formats: ["es"], fileName: () => "v5.js" } } });
