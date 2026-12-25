#!/usr/bin/env node
/**
 * Type-check a consumer that imports every public `jods` subpath against the
 * built package under `moduleResolution: "node16"` and `"nodenext"`, for both
 * ESM (`.mts`) and CJS (`.cts`).
 *
 * Also scans declaration files under dist so the check fails if
 * extensionless relative imports reappear.
 */
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");
const fixture = join(root, "scripts/consumer-types/consumer.ts");
const declarationFixture = join(root, "scripts/consumer-types/declaration.ts");
const tsc = join(root, "node_modules/typescript/bin/tsc");

const PUBLIC_SUBPATHS = [
  ".",
  "./react",
  "./preact",
  "./remix",
  "./react-router",
  "./zod",
  "./history",
  "./persist",
  "./persist/adapters",
  "./persist/local",
  "./persist/session",
  "./persist/indexeddb",
  "./sync",
  "./stream",
  "./element",
  "./h",
  "./html",
  "./html/hydrate",
  "./list",
  "./batch",
  "./i18n",
];

function walk(dir, acc = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, acc);
    else acc.push(path);
  }
  return acc;
}

function collectRelativeSpecifiers(file, text) {
  const sourceFile = ts.createSourceFile(
    file,
    text,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TS
  );
  const specs = [];

  function visit(node) {
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      specs.push(node.moduleSpecifier.text);
    } else if (
      ts.isImportTypeNode(node) &&
      ts.isLiteralTypeNode(node.argument) &&
      ts.isStringLiteral(node.argument.literal)
    ) {
      specs.push(node.argument.literal.text);
    } else if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword &&
      node.arguments.length === 1 &&
      ts.isStringLiteral(node.arguments[0])
    ) {
      specs.push(node.arguments[0].text);
    }
    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
  return specs.filter((spec) => spec.startsWith("."));
}

function scanDeclarations() {
  const failures = [];
  if (!existsSync(join(dist, "index.d.ts"))) {
    failures.push("dist/index.d.ts is missing; run pnpm build first");
    return failures;
  }

  const files = walk(dist);
  const dts = files.filter((file) => file.endsWith(".d.ts"));
  const cts = files.filter((file) => file.endsWith(".d.cts"));

  if (dts.length === 0) failures.push("no dist/**/*.d.ts files found");
  if (cts.length === 0) failures.push("no dist/**/*.d.cts files found");

  for (const file of dts) {
    const ctsPath = file.replace(/\.d\.ts$/, ".d.cts");
    if (!existsSync(ctsPath)) {
      failures.push(`${file}: missing matching ${ctsPath}`);
    }
    for (const spec of collectRelativeSpecifiers(file, readFileSync(file, "utf8"))) {
      if (!/\.(?:js|json)$/.test(spec)) {
        failures.push(`${file}: extensionless or non-.js relative specifier '${spec}'`);
      }
    }
  }

  for (const file of cts) {
    for (const spec of collectRelativeSpecifiers(file, readFileSync(file, "utf8"))) {
      if (!/\.(?:cjs|json)$/.test(spec)) {
        failures.push(`${file}: extensionless or non-.cjs relative specifier '${spec}'`);
      }
    }
  }

  return failures;
}

function linkPackage(consumerDir) {
  const modules = join(consumerDir, "node_modules");
  mkdirSync(modules, { recursive: true });
  symlinkSync(root, join(modules, "jods"), "dir");

  const peers = [
    "react",
    "react-dom",
    "preact",
    "react-router",
    "zod",
    "@types/react",
    "@types/react-dom",
    "@remix-run/react",
    "@remix-run/node",
  ];
  for (const name of peers) {
    const from = join(root, "node_modules", name);
    if (!existsSync(from)) continue;
    const to = join(modules, name);
    mkdirSync(dirname(to), { recursive: true });
    symlinkSync(from, to, "dir");
  }
}

function writeConsumer(consumerDir, kind) {
  const isEsm = kind === "esm";
  writeFileSync(
    join(consumerDir, "package.json"),
    JSON.stringify(
      {
        name: `jods-consumer-${kind}`,
        private: true,
        type: isEsm ? "module" : "commonjs",
      },
      null,
      2
    )
  );
  const ext = isEsm ? ".mts" : ".cts";
  cpSync(fixture, join(consumerDir, `consumer${ext}`));
  linkPackage(consumerDir);
}

function typecheck(consumerDir, module, moduleResolution, kind) {
  const ext = kind === "esm" ? ".mts" : ".cts";
  const tsconfig = {
    compilerOptions: {
      module,
      moduleResolution,
      strict: true,
      noEmit: true,
      skipLibCheck: false,
      target: "ES2022",
      lib: ["ES2022", "DOM"],
      types: [],
      jsx: "react-jsx",
    },
    include: [`consumer${ext}`],
  };
  writeFileSync(
    join(consumerDir, "tsconfig.json"),
    JSON.stringify(tsconfig, null, 2)
  );

  const result = spawnSync(tsc, ["-p", "tsconfig.json", "--pretty", "false"], {
    cwd: consumerDir,
    encoding: "utf8",
    env: process.env,
  });

  const output = `${result.stdout ?? ""}${result.stderr ?? ""}`.trim();
  const errorLines = output
    .split("\n")
    .filter((line) => /error TS\d+/.test(line));
  const relevant = errorLines.filter((line) => {
    // Third-party declaration bugs (for example Remix File.bytes) are out of
    // scope. Keep consumer errors and errors inside the linked jods package.
    if (line.includes("/node_modules/") && !line.includes("/node_modules/jods/")) {
      return false;
    }
    return true;
  });

  return {
    ok:
      relevant.length === 0 &&
      (result.status === 0 || errorLines.length > 0),
    output: relevant.join("\n") || output,
    label: `${kind} module=${module} moduleResolution=${moduleResolution}`,
  };
}

function declarationEmit(consumerDir, module, moduleResolution) {
  writeFileSync(
    join(consumerDir, "package.json"),
    JSON.stringify(
      {
        name: "jods-consumer-declaration",
        private: true,
        type: "module",
      },
      null,
      2
    )
  );
  cpSync(declarationFixture, join(consumerDir, "declaration.ts"));
  linkPackage(consumerDir);

  const tsconfig = {
    compilerOptions: {
      module,
      moduleResolution,
      strict: true,
      declaration: true,
      emitDeclarationOnly: true,
      skipLibCheck: false,
      target: "ES2022",
      lib: ["ES2022", "DOM"],
      types: [],
      outDir: "out",
    },
    include: ["declaration.ts"],
  };
  writeFileSync(
    join(consumerDir, "tsconfig.json"),
    JSON.stringify(tsconfig, null, 2)
  );

  const result = spawnSync(tsc, ["-p", "tsconfig.json", "--pretty", "false"], {
    cwd: consumerDir,
    encoding: "utf8",
    env: process.env,
  });

  const output = `${result.stdout ?? ""}${result.stderr ?? ""}`.trim();
  const dtsPath = join(consumerDir, "out", "declaration.d.ts");
  const dts = existsSync(dtsPath) ? readFileSync(dtsPath, "utf8") : "";
  const ok =
    result.status === 0 &&
    !/error TS2742/.test(output) &&
    dts.includes("StoreData") &&
    dts.includes("readonly doubled");

  return {
    ok,
    output:
      output ||
      (dts
        ? dts
        : "declaration emit produced no declaration.d.ts"),
    label: `declaration module=${module} moduleResolution=${moduleResolution}`,
  };
}

/** The oldest TypeScript that the README names, with its default target (ES5) and every file checked. */
function oldestTypeScript(consumerDir) {
  const own = PUBLIC_SUBPATHS.filter((p) => !/react|remix|zod|\/h$/.test(p)); // the others need a package of their own
  writeFileSync(
    join(consumerDir, "oldest.ts"),
    own.map((p, i) => `import * as m${i} from "jods${p.slice(1)}";\nexport type M${i} = typeof m${i};\n`).join("") +
      `import { History } from "jods/history";
// A subclass that takes the name of a private member would stop the recording.
// @ts-expect-error
export class A extends History<{ n: number }> { open = 1; }
// @ts-expect-error
export class B extends History<{ n: number }> { last() {} }
`
  );
  linkPackage(consumerDir);
  const args = "--strict --noEmit --module commonjs --moduleResolution node --lib ES2022,DOM --pretty false oldest.ts";
  const { status, stdout, stderr } = spawnSync(
    process.execPath,
    [join(root, "node_modules/typescript-oldest/bin/tsc"), ...args.split(" ")],
    { cwd: consumerDir, encoding: "utf8" }
  );
  return { ok: status === 0, output: `${stdout}${stderr}`, label: "oldest TypeScript, no target, no skipLibCheck" };
}

function checkExportsShape() {
  const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  const failures = [];
  for (const subpath of PUBLIC_SUBPATHS) {
    const entry = pkg.exports?.[subpath];
    if (!entry || typeof entry !== "object") {
      failures.push(`package.json exports missing ${subpath}`);
      continue;
    }
    // Without `types`, TypeScript takes the .d.ts or .d.cts next to the JavaScript.
    const next = (to) => typeof to === "string" && to.replace(/\.(c?)js$/, ".d.$1ts");
    const importTypes = entry.import?.types ?? next(entry.import);
    const requireTypes = entry.require?.types ?? next(entry.require);
    if (!importTypes) failures.push(`${subpath}: missing import types`);
    if (!requireTypes) failures.push(`${subpath}: missing require types (.d.cts)`);
    if (requireTypes && !requireTypes.endsWith(".d.cts")) {
      failures.push(`${subpath}: require types should be .d.cts, got ${requireTypes}`);
    }
    if (importTypes && !existsSync(join(root, importTypes))) {
      failures.push(`${subpath}: import types file missing at ${importTypes}`);
    }
    if (requireTypes && !existsSync(join(root, requireTypes))) {
      failures.push(`${subpath}: require types file missing at ${requireTypes}`);
    }
  }
  return failures;
}

const failures = [...scanDeclarations(), ...checkExportsShape()];
if (failures.length) {
  console.error("[check-consumer-types] declaration scan failed:");
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}

if (!existsSync(fixture)) {
  console.error(`[check-consumer-types] missing fixture ${fixture}`);
  process.exit(1);
}

if (!existsSync(declarationFixture)) {
  console.error(
    `[check-consumer-types] missing fixture ${declarationFixture}`
  );
  process.exit(1);
}

const tmp = mkdtempSync(join(tmpdir(), "jods-consumer-types-"));
const cases = [
  { kind: "esm", module: "Node16", moduleResolution: "node16" },
  { kind: "esm", module: "NodeNext", moduleResolution: "nodenext" },
  { kind: "cjs", module: "Node16", moduleResolution: "node16" },
  { kind: "cjs", module: "NodeNext", moduleResolution: "nodenext" },
];

try {
  const typeFailures = [];
  for (const testCase of cases) {
    const dir = join(tmp, `${testCase.kind}-${testCase.moduleResolution}`);
    mkdirSync(dir, { recursive: true });
    writeConsumer(dir, testCase.kind);
    const result = typecheck(
      dir,
      testCase.module,
      testCase.moduleResolution,
      testCase.kind
    );
    if (!result.ok) {
      typeFailures.push(`${result.label}\n${result.output}`);
    } else {
      console.log(`[check-consumer-types] ok ${result.label}`);
    }
  }

  const declarationCases = [
    { module: "ESNext", moduleResolution: "bundler" },
    { module: "Node16", moduleResolution: "node16" },
    { module: "NodeNext", moduleResolution: "nodenext" },
  ];
  for (const testCase of declarationCases) {
    const dir = join(tmp, `declaration-${testCase.moduleResolution}`);
    mkdirSync(dir, { recursive: true });
    const result = declarationEmit(
      dir,
      testCase.module,
      testCase.moduleResolution
    );
    if (!result.ok) {
      typeFailures.push(`${result.label}\n${result.output}`);
    } else {
      console.log(`[check-consumer-types] ok ${result.label}`);
    }
  }

  const dir = join(tmp, "oldest");
  mkdirSync(dir);
  const oldest = oldestTypeScript(dir);
  if (!oldest.ok) typeFailures.push(`${oldest.label}\n${oldest.output}`);
  else console.log(`[check-consumer-types] ok ${oldest.label}`);

  if (typeFailures.length) {
    console.error("[check-consumer-types] consumer type-check failed:");
    for (const failure of typeFailures) console.error(failure);
    process.exit(1);
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

console.log(
  "[check-consumer-types] all public subpaths type-check under node16/nodenext (ESM and CJS)"
);
