import { defineConfig } from "vite";
import { resolve } from "path";
import { fileURLToPath } from "url";
import { dirname } from "path";
import { stripDebugCalls } from "./vite.strip-debug.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

/** The core: every entry uses the same copy, whichever build it comes from. */
function isEngine(id: string): boolean {
  return /\/(store\/engine|computed-value)(\.ts)?$/.test(id.replace(/\\/g, "/"));
}

/** What src/index.dev.ts, src/persist.dev.ts, src/persist-local.dev.ts and src/live.dev.ts are a layer over. */
function isPublished(id: string): boolean {
  return /(^|\/)(index|persist\/local|live\/index)$/.test(id);
}

// Development `jods/element` build. Production `vite build` bakes
// NODE_ENV to "production" and strips the static-props freeze. This
// second pass writes dist/element.dev.js and dist/element.dev.cjs with
// NODE_ENV baked to "development" so npm consumers get the freeze.
// The core stays external, so this build shares dist/engine.js.
//
// `jods` gets dist/index.dev.js the same way, but as a thin layer over
// dist/index.js: the core stays one copy, whichever build an entry comes from.
// So do `jods/persist`, `jods/persist/local` and `jods/live`.
export default defineConfig({
  define: {
    "process.env.NODE_ENV": JSON.stringify("development"),
    "process.env.GITHUB_ACTIONS": "undefined",
    "process.env.DEBUG": "undefined",
  },
  build: {
    target: "es2020",
    emptyOutDir: false,
    lib: {
      entry: {
        "element.dev": resolve(__dirname, "src/element/index.ts"),
        "index.dev": resolve(__dirname, "src/index.dev.ts"),
        "persist.dev": resolve(__dirname, "src/persist.dev.ts"),
        "persist-local.dev": resolve(__dirname, "src/persist-local.dev.ts"),
        "live.dev": resolve(__dirname, "src/live.dev.ts"),
      },
      formats: ["es", "cjs"],
    },
    rollupOptions: {
      external: (id) => isEngine(id) || (!id.startsWith("/") && isPublished(id)),
      output: {
        exports: "named",
      },
    },
    sourcemap: true,
    minify: "esbuild",
  },
  esbuild: {
    target: "es2020",
  },
  plugins: [
    stripDebugCalls(),
    {
      name: "jods-dev-share-core",
      generateBundle(options, bundle) {
        for (const file of Object.values(bundle)) {
          if (file.type !== "chunk") continue;
          file.code = file.code
            .replace(
              /(from\s*|require\(\s*)["'][^"']*\/(?:store\/engine|computed-value)(?:\.ts)?["']/g,
              `$1"./engine.${options.format === "es" ? "js" : "cjs"}"`
            )
            .replace(
              /(from\s*|require\(\s*)["'][^"']*\/persist\/index["']/g,
              `$1"./persist.${options.format === "es" ? "js" : "cjs"}"`
            )
            .replace(
              /(from\s*|require\(\s*)["'][^"']*\/live\/index["']/g,
              `$1"./live.${options.format === "es" ? "js" : "cjs"}"`
            )
            .replace(
              /(from\s*|require\(\s*)["'][^"']*\/index["']/g,
              `$1"./index.${options.format === "es" ? "js" : "cjs"}"`
            )
            .replace(
              /(from\s*|require\(\s*)["'][^"']*\/persist\/local["']/g,
              `$1"./persist-local.${options.format === "es" ? "js" : "cjs"}"`
            );
        }
      },
    },
  ],
});
