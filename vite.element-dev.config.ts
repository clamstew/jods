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

// Production ESM minifies subscriber-bag export names (withSubscriberBag -> w).
// Letter aliases are assigned from the original export name's first character
// and validated against dist/subscriber-bag.js + dist/element.js. Do not zip
// by import order (rollup reorders imports by use-site).
const BAG_EXPORT = {
  withSubscriberBag: "w",
  runWithSubscriberBag: "r",
  getCurrentSubscriber: "g",
  setCurrentSubscriber: "s",
  subscriberBag: "a",
  installBag: "i",
} as const;

function esmExportAliases(): Record<string, string> {
  const srcNames = importedNames(
    readFileSync(resolve(__dirname, "src/element/index.ts"), "utf8"),
    /import\s*\{([^}]+)\}\s*from\s*["'][^"']*subscriber-bag["']/
  );
  const distNames = new Set(
    importedNames(
      readFileSync(resolve(__dirname, "dist/element.js"), "utf8"),
      /import\s*\{([^}]+)\}\s*from\s*["']\.\/subscriber-bag\.js["']/
    )
  );
  const bagExportMatch = readFileSync(
    resolve(__dirname, "dist/subscriber-bag.js"),
    "utf8"
  ).match(/export\s*\{([^}]+)\}/);
  const bagExported = new Set(
    (bagExportMatch?.[1] || "")
      .split(",")
      .map((part) => {
        // "u as g" -> g; "c as w" -> w; bare "x" -> x
        const bits = part.trim().split(/\s+as\s+/);
        return (bits[1] || bits[0] || "").trim();
      })
      .filter(Boolean)
  );
  const aliases: Record<string, string> = {};
  for (const name of srcNames) {
    const mangled = BAG_EXPORT[name as keyof typeof BAG_EXPORT];
    if (!mangled || !distNames.has(mangled) || !bagExported.has(mangled)) {
      throw new Error(
        `element.dev could not map subscriber-bag export "${name}" (expected "${mangled}")`
      );
    }
    aliases[name] = mangled;
  }
  if (!srcNames.length) {
    throw new Error(
      "element.dev could not map subscriber-bag exports from dist/element.js"
    );
  }
  return aliases;
}

// The entries whose development build is a thin layer over the published file:
// what `src/<name>.dev.ts` imports, and the published file for it.
const LAYERS: Record<string, string> = {
  "./index": "index",
  "./html": "html",
  "./sync": "sync",
  "./persist/local": "persist-local",
};

// Development `jods/element` build. Production `vite build` bakes
// NODE_ENV to "production" and strips the static-props freeze. This
// second pass writes dist/element.dev.js and dist/element.dev.cjs with
// NODE_ENV baked to "development" so npm consumers get the freeze.
// subscriber-bag stays external so this build shares the production chunk.
//
// `jods` gets dist/index.dev.js the same way, but as a thin layer over
// dist/index.js: the core stays one copy, whichever build an entry comes from.
// So do the other entries in LAYERS.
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
        ...Object.fromEntries(
          Object.values(LAYERS).map((name) => [
            name + ".dev",
            resolve(__dirname, `src/${name}.dev.ts`),
          ])
        ),
      },
      formats: ["es", "cjs"],
    },
    rollupOptions: {
      external: isSubscriberBag,
      output: {
        exports: "named",
        // What the layers share goes into one file, dist/dev-hints-<hash>.js
        manualChunks: (id) =>
          /\/src\/(dev\/|core\/store\/store-meta)/.test(id.replace(/\\/g, "/")) ? "dev-hints" : undefined,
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
      name: "jods-dev-layers",
      enforce: "pre",
      resolveId(id, importer) {
        if (importer?.endsWith(".dev.ts") && LAYERS[id])
          return { id: "jods-published:" + LAYERS[id], external: true };
      },
    },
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
            )
            .replace(
              /jods-published:([\w-]+)/g,
              `./$1.${options.format === "es" ? "js" : "cjs"}`
            );
          if (options.format === "es") {
            file.code = file.code.replace(
              /import\s*\{([^}]+)\}\s*from\s*["']\.\/subscriber-bag\.js["']/,
              (_match, names: string) => {
                const rewritten = names.replace(
                  /\b[A-Za-z_$][\w$]*\b/g,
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
