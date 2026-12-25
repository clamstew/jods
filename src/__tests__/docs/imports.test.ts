// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { expect, it } from "vitest";

// Every name the docs import from jods must exist. People and coding agents copy
// these lines as they are.
const root = join(__dirname, "../../..");
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? files(join(dir, e.name))
      : /\.(md|mdx|jsx|tsx)$/.test(e.name)
        ? [join(dir, e.name)]
        : []
  );
}

const SPECIAL: Record<string, string> = {
  jods: "src/index.ts",
  "jods/persist/adapters": "src/persist-adapters.ts",
  "jods/persist/local": "src/persist/local.ts",
  "jods/persist/session": "src/persist/session.ts",
  "jods/persist/indexeddb": "src/persist/indexeddb.ts",
  "jods/react": "src/react-integration.ts",
  "jods/preact": "src/preact-integration.ts",
  "jods/react-router": "src/react-router-integration.ts",
  "jods/remix": "src/remix-integration.ts",
  "jods/zod": "src/zod.ts",
  "jods/html/hydrate": "src/html/hydrate.ts",
};

const entryOf = (name: string) =>
  join(root, SPECIAL[name] ?? `src/${name.slice(5)}/index.ts`);

/** Exported names, types included, for each entry. */
function exportsOf(names: string[]): Map<string, Set<string>> {
  const program = ts.createProgram(names.map(entryOf), {
    noEmit: true,
    skipLibCheck: true,
    jsx: ts.JsxEmit.ReactJSX,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    module: ts.ModuleKind.ESNext,
    target: ts.ScriptTarget.ES2022,
    types: [],
  });
  const checker = program.getTypeChecker();
  return new Map(
    names.map((name) => {
      const source = program.getSourceFile(entryOf(name))!;
      const symbols = checker.getExportsOfModule(
        checker.getSymbolAtLocation(source)!
      );
      return [name, new Set(symbols.map((s) => s.name))];
    })
  );
}

it("docs import only names that jods exports", () => {
  const docs = [
    join(root, "README.md"),
    ...files(join(root, "docs/docs")),
    ...files(join(root, "docs/i18n")),
  ].filter((f) => !f.includes("migration-2.0")); // shows the old imports too
  const uses = docs.flatMap((file) =>
    [
      ...readFileSync(file, "utf8").matchAll(
        /import\s+(?:type\s+)?\{([^}]+)\}\s+from\s+["'](jods(?:\/[\w/-]+)?)["']/g
      ),
    ].map((m) => ({ file: file.slice(root.length + 1), names: m[1], entry: m[2] }))
  );
  const isEntry = (name: string) => name.replace("jods", ".") in pkg.exports;
  const exported = exportsOf([...new Set(uses.map((u) => u.entry))].filter(isEntry));
  const wrong = uses.flatMap(({ file, names, entry }) =>
    names
      .replace(/\/\/.*$/gm, "")
      .split(",")
      .map((part) => part.trim().replace(/^type\s+/, "").split(/\s+as\s+/)[0])
      .filter((name) => name && !exported.get(entry)?.has(name))
      .map((name) => `${file}: ${entry} has no ${name}`)
  );
  expect(wrong.join("\n")).toBe("");
}, 30_000);
