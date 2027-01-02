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

/** What src/index.dev.ts, src/live.dev.ts and src/web.dev.ts are a layer over. `jods/element`, `jods/html`, `jods/batch` and `jods/stream` have a build of their own here. */
function isPublished(id: string): boolean {
  return /(^|\/)(index|(live|html)\/index)$/.test(id) && !/element\/index$/.test(id);
}

// Development `jods/element` build. Production `vite build` bakes
// NODE_ENV to "production" and strips the static-props freeze. This
// second pass writes dist/element.dev.js and dist/element.dev.cjs with
// NODE_ENV baked to "development" so npm consumers get the freeze.
// The core stays external, so this build shares dist/engine.js.
//
// `jods` gets dist/index.dev.js the same way, but as a thin layer over
// dist/index.js: the core stays one copy, whichever build an entry comes from.
// So does `jods/live`. `jods/html`, `jods/batch` and `jods/stream` are built here with NODE_ENV=development, the same way as `jods/element`. `jods/html/hydrate` in development uses that runtime, plus the miss() hint. `jods/web` passes on `jods`, `jods/element` and `jods/html` of this build.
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
        "html.dev": resolve(__dirname, "src/html/index.ts"),
        "batch.dev": resolve(__dirname, "src/batch/index.ts"),
        "stream.dev": resolve(__dirname, "src/stream/index.ts"),
        "index.dev": resolve(__dirname, "src/index.dev.ts"),
        "live.dev": resolve(__dirname, "src/live.dev.ts"),
        "web.dev": resolve(__dirname, "src/web.dev.ts"),
        "html-hydrate.dev": resolve(__dirname, "src/html-hydrate.dev.ts"),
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
    {
      // Published development entries share the production core, which has no
      // serializability check. Source builds already run it in that core.
      name: "jods-dev-serializable",
      enforce: "pre" as const,
      apply: "build" as const,
      transform(code: string, id: string) {
        const path = id.split("?")[0];
        if (path === resolve(__dirname, "src/index.dev.ts")) {
          const before = "  const made = store0(initial);";
          if (!code.includes(before)) throw new Error("dev store() changed");
          return {
            code: "import { checkStoreStateSerializable } from \"./core/store/serializable\";\n" +
              code.replace(before, "  untracked(() => checkStoreStateSerializable(initial));\n" + before),
            map: null,
          };
        }
        if (path === resolve(__dirname, "src/core/store/serializable.ts")) {
          const next = code
            .replace("import { debug } from \"../../utils/debug\";", "")
            .replace("debug.warn(\n    \"store\",\n    `", "console.warn(`[jods:store] ");
          if (next === code || next.includes("debug.warn(\n")) throw new Error("serializable warning changed");
          return { code: next, map: null };
        }
      },
    },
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
              /(from\s*|require\(\s*)["'][^"']*\/html\/index["']/g,
              `$1"./html.dev.${options.format === "es" ? "js" : "cjs"}"`
            )
            .replace(
              /(from\s*|require\(\s*)["'][^"']*\/batch(?:\/index)?(?:\.ts)?["']/g,
              `$1"./batch.dev.${options.format === "es" ? "js" : "cjs"}"`
            )
            .replace(
              /(from\s*|require\(\s*)["'][^"']*\/live\/index["']/g,
              `$1"./live.${options.format === "es" ? "js" : "cjs"}"`
            )
            .replace(
              /(from\s*|require\(\s*)["'][^"']*\/index["']/g,
              `$1"./index.${options.format === "es" ? "js" : "cjs"}"`
            );
        }
      },
    },
  ],
});
