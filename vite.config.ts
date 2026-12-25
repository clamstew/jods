import { defineConfig } from "vitest/config";
import dts from "vite-plugin-dts";
import { resolve } from "path";
import { fileURLToPath } from "url";
import { dirname } from "path";
import { stripDebugCalls } from "./vite.strip-debug.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

export default defineConfig(({ command }) => ({
  // Bake production env into published builds so browser scripts don't
  // reference process.env (which throws without a bundler) and so debug
  // logging stays off by default. History defaults to active when imported
  // (`jods/history`); pass `{ active: false }` to opt out.
  define:
    command === "build"
      ? {
          "process.env.NODE_ENV": JSON.stringify("production"),
          "process.env.GITHUB_ACTIONS": "undefined",
          "process.env.DEBUG": "undefined",
        }
      : undefined,
  build: {
    // ES2020 keeps `?.` and `??` native, so entries stay small. ES2022 would save
    // about 65 bytes more, but tools and Node versions that read only ES2020
    // work with jods: only nested, array and computed values and elements call
    // Object.hasOwn().
    target: "es2020",
    lib: {
      entry: {
        index: resolve(__dirname, "src/index.ts"),
        react: resolve(__dirname, "src/react-integration.ts"),
        preact: resolve(__dirname, "src/preact-integration.ts"),
        remix: resolve(__dirname, "src/remix-integration.ts"),
        "react-router": resolve(__dirname, "src/react-router-integration.ts"),
        zod: resolve(__dirname, "src/zod.ts"),
        // Optional extras as separate entries so unused apps pay 0 bytes on
        // the main `jods` entry (see package.json "exports").
        history: resolve(__dirname, "src/history/index.ts"),
        persist: resolve(__dirname, "src/persist/index.ts"),
        "persist-adapters": resolve(__dirname, "src/persist-adapters.ts"),
        "persist-local": resolve(__dirname, "src/persist/local.ts"),
        "persist-session": resolve(__dirname, "src/persist/session.ts"),
        "persist-indexeddb": resolve(__dirname, "src/persist/indexeddb.ts"),
        sync: resolve(__dirname, "src/sync/index.ts"),
        stream: resolve(__dirname, "src/stream/index.ts"),
        element: resolve(__dirname, "src/element/index.ts"),
        h: resolve(__dirname, "src/h/index.ts"),
        html: resolve(__dirname, "src/html/index.ts"),
        "html-hydrate": resolve(__dirname, "src/html/hydrate.ts"),
        list: resolve(__dirname, "src/list/index.ts"),
        batch: resolve(__dirname, "src/batch/index.ts"),
        i18n: resolve(__dirname, "src/i18n/index.ts"),
      },
      formats: ["es", "cjs"],
    },
    rollupOptions: {
      output: {
        exports: "named",
        // Keep subscriber-bag in its own chunk so element.dev can share it.
        manualChunks(id) {
          if (id.replace(/\\/g, "/").includes("/core/store/subscriber-bag"))
            return "subscriber-bag";
        },
      },
      // Peers/optionals: leave for the host app (Remix/Zod already declared
      // as optional peerDependencies in package.json).
      external: [
        "react",
        "preact",
        "preact/hooks",
        "zod",
        "react-router",
        "@remix-run/react",
        "@remix-run/node",
      ],
    },
    sourcemap: true,
    // Vite skips terser for ESM lib builds; esbuild minify actually runs on ESM.
    minify: "esbuild",
  },
  esbuild: {
    target: "es2020",
    jsx: "automatic",
    jsxImportSource: "react",
  },
  plugins: [
    // One-place production strip of debug.* call sites (see vite.strip-debug.js).
    // Vitest/dev keep full logging; only `vite build` applies this.
    ...(command === "build" ? [stripDebugCalls()] : []),
    ...(command === "build"
      ? [
          {
            name: "jods-stable-subscriber-bag",
            generateBundle(
              options: { format?: string },
              bundle: Record<
                string,
                { type: string; name?: string; fileName: string; code?: string }
              >
            ) {
              const isCjs =
                options.format === "cjs" || options.format === "commonjs";
              const stable = isCjs
                ? "subscriber-bag.cjs"
                : "subscriber-bag.js";
              let hashed: string | undefined;
              for (const [fileName, file] of Object.entries(bundle)) {
                if (file.type === "chunk" && file.name === "subscriber-bag") {
                  hashed = fileName;
                  break;
                }
              }
              if (!hashed || hashed === stable) return;
              const chunk = bundle[hashed];
              delete bundle[hashed];
              chunk.fileName = stable;
              bundle[stable] = chunk;
              const hashedMap = `${hashed}.map`;
              const stableMap = `${stable}.map`;
              if (bundle[hashedMap]) {
                const map = bundle[hashedMap];
                delete bundle[hashedMap];
                map.fileName = stableMap;
                bundle[stableMap] = map;
              }
              for (const file of Object.values(bundle)) {
                if (file.type !== "chunk" || !file.code) continue;
                file.code = file.code.split(hashed).join(stable);
              }
            },
          },
        ]
      : []),
    // Removed vite-plugin-dts - using tsc directly for type declarations
    // Run: pnpm build:types after vite build
  ],
  test: {
    globals: true,
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    coverage: {
      provider: "v8",
      reporter: ["text", "json", "html"],
    },
    include: ["src/**/*.{test,spec}.{js,ts,jsx,tsx}"],
    exclude: ["**/node_modules/**", "**/dist/**"],
    testTimeout: 10000,
    includeSource: ["src/**/*.{js,ts}"],
  },
}));
