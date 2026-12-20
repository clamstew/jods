import { defineConfig } from "vite";
import { readFileSync } from "fs";
import { resolve } from "path";
import { fileURLToPath } from "url";
import { dirname } from "path";
import { stripDebugCalls } from "./vite.strip-debug.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

function isSubscriberBag(id: string): boolean {
  return id.replace(/\\/g, "/").includes("subscriber-bag");
}

function importedNames(code: string, from: RegExp): string[] {
  const match = code.match(from);
  if (!match) return [];
  return match[1]
    .split(",")
    .map((part) => part.trim().split(/\s+as\s+/)[0])
    .filter(Boolean);
}

// Production ESM minifies internal export names (`withSubscriberBag` -> `w`).
// Zip the source import order with dist/element.js so element.dev binds the
// same mangled exports from the shared chunk.
function esmExportAliases(): Record<string, string> {
  const srcNames = importedNames(
    readFileSync(resolve(__dirname, "src/element/index.ts"), "utf8"),
    /import\s*\{([^}]+)\}\s*from\s*["'][^"']*subscriber-bag["']/
  );
  const distNames = importedNames(
    readFileSync(resolve(__dirname, "dist/element.js"), "utf8"),
    /import\s*\{([^}]+)\}\s*from\s*["']\.\/subscriber-bag\.js["']/
  );
  const aliases: Record<string, string> = {};
  srcNames.forEach((name, i) => {
    if (distNames[i]) aliases[name] = distNames[i];
  });
  if (
    srcNames.length === 0 ||
    srcNames.length !== distNames.length ||
    srcNames.some((name) => !aliases[name])
  ) {
    throw new Error(
      "element.dev could not map subscriber-bag exports from dist/element.js"
    );
  }
  return aliases;
}

// Development `jods/element` build. Production `vite build` bakes
// NODE_ENV to "production" and strips the static-props freeze. This
// second pass writes dist/element.dev.js and dist/element.dev.cjs with
// NODE_ENV baked to "development" so npm consumers get the freeze.
// subscriber-bag stays external so this build shares the production chunk.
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
      entry: resolve(__dirname, "src/element/index.ts"),
      formats: ["es", "cjs"],
      fileName: (format) =>
        format === "es" ? "element.dev.js" : "element.dev.cjs",
    },
    rollupOptions: {
      external: (id) => isSubscriberBag(id),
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
      name: "jods-element-dev-subscriber-bag",
      generateBundle(options, bundle) {
        const target =
          options.format === "cjs" || options.format === "commonjs"
            ? "./subscriber-bag.cjs"
            : "./subscriber-bag.js";
        const aliases =
          options.format === "es"
            ? esmExportAliases()
            : {};
        for (const file of Object.values(bundle)) {
          if (file.type !== "chunk") continue;
          file.code = file.code
            .replace(
              /from\s*["'][^"']*subscriber-bag[^"']*["']/g,
              `from "${target}"`
            )
            .replace(
              /require\(\s*["'][^"']*subscriber-bag[^"']*["']\s*\)/g,
              `require("${target}")`
            );
          if (options.format === "es") {
            file.code = file.code.replace(
              /import\s*\{([^}]+)\}\s*from\s*["']\.\/subscriber-bag\.js["']/,
              (_match, names: string) => {
                const rewritten = names.replace(
                  /\b(withSubscriberBag|runWithSubscriberBag)\b/g,
                  (name) => aliases[name] || name
                );
                return `import {${rewritten}} from "./subscriber-bag.js"`;
              }
            );
          }
        }
      },
    },
  ],
});
