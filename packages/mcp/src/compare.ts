import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { countLoc, formatBytes } from "./format.js";
import { gzipBytes, estimateBundleSize } from "./size.js";
import { resolveJods } from "./resolve.js";

export type BaselineId =
  | "react-zustand"
  | "react-redux-toolkit"
  | "lit"
  | "preact-signals";

const REFERENCE_TABLE: Record<
  BaselineId,
  { label: string; version: string; gzipBytes: number; note: string }
> = {
  "react-zustand": {
    label: "React + Zustand",
    version: "react@19.3.1 + zustand@5.1.0",
    gzipBytes: 48000,
    note: "Versioned reference table used when local node_modules packages are missing. React itself is typically external in app bundles.",
  },
  "react-redux-toolkit": {
    label: "React + Redux Toolkit",
    version: "react@19.3.1 + @reduxjs/toolkit@2.8.2",
    gzipBytes: 62000,
    note: "Versioned reference table used when local node_modules packages are missing.",
  },
  lit: {
    label: "Lit",
    version: "lit@3.3.0",
    gzipBytes: 18000,
    note: "Versioned reference table used when local node_modules packages are missing.",
  },
  "preact-signals": {
    label: "Preact + Signals",
    version: "preact@11.3.0 + @preact/signals@2.1.0",
    gzipBytes: 14000,
    note: "Versioned reference table used when local node_modules packages are missing.",
  },
};

const BASELINE_PACKAGES: Record<BaselineId, string[]> = {
  "react-zustand": ["react", "zustand"],
  "react-redux-toolkit": ["react", "@reduxjs/toolkit"],
  lit: ["lit"],
  "preact-signals": ["preact", "@preact/signals-core"],
};

function packageEntry(pkgRoot: string): string | null {
  const pkgPath = join(pkgRoot, "package.json");
  if (!existsSync(pkgPath)) return null;
  const pkg = JSON.parse(readFileSync(pkgPath, "utf8")) as {
    module?: string;
    main?: string;
    exports?: unknown;
  };
  const candidates = [pkg.module, pkg.main, "index.js", "dist/index.js"].filter(
    Boolean
  ) as string[];
  for (const rel of candidates) {
    const abs = join(pkgRoot, rel);
    if (existsSync(abs) && statSync(abs).isFile()) return abs;
  }
  return null;
}

function findNodeModules(startDirs: string[]): string | null {
  for (const start of startDirs) {
    let dir = resolve(start);
    for (let i = 0; i < 6; i++) {
      const nm = join(dir, "node_modules");
      if (existsSync(nm)) return nm;
      const parent = dirname(dir);
      if (parent === dir) break;
      dir = parent;
    }
  }
  return null;
}

function measureLocalBaseline(
  baseline: BaselineId,
  projectDir?: string
): { bytes: number; packages: Array<{ name: string; version: string; bytes: number }> } | null {
  const starts = [
    projectDir,
    process.cwd(),
    resolveJods(projectDir).packageRoot,
  ].filter(Boolean) as string[];
  const nm = findNodeModules(starts);
  if (!nm) return null;
  const packages = [];
  for (const name of BASELINE_PACKAGES[baseline]) {
    const root = join(nm, name);
    const entry = packageEntry(root);
    if (!entry) return null;
    const version = (
      JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as {
        version?: string;
      }
    ).version ?? "unknown";
    packages.push({
      name,
      version,
      bytes: gzipBytes(readFileSync(entry)),
    });
  }
  return {
    bytes: packages.reduce((sum, item) => sum + item.bytes, 0),
    packages,
  };
}

export function compareMigrationSize(input: {
  beforeCode: string;
  afterCode: string;
  jodsSubpaths: string[];
  baseline?: BaselineId;
  projectDir?: string;
}) {
  const beforeBytes = gzipBytes(input.beforeCode);
  const afterBytes = gzipBytes(input.afterCode);
  const jods = estimateBundleSize({
    subpaths: input.jodsSubpaths,
    projectDir: input.projectDir,
  });

  let baseline = null;
  if (input.baseline) {
    const local = measureLocalBaseline(input.baseline, input.projectDir);
    if (local) {
      baseline = {
        id: input.baseline,
        source: "local-node_modules",
        bytes: local.bytes,
        formatted: formatBytes(local.bytes),
        packages: local.packages.map((item) => ({
          ...item,
          formatted: formatBytes(item.bytes),
        })),
      };
    } else {
      const ref = REFERENCE_TABLE[input.baseline];
      baseline = {
        id: input.baseline,
        source: "versioned-reference-table",
        label: ref.label,
        version: ref.version,
        bytes: ref.gzipBytes,
        formatted: formatBytes(ref.gzipBytes),
        note: ref.note,
      };
    }
  }

  return {
    before: {
      bytes: beforeBytes,
      formatted: formatBytes(beforeBytes),
      loc: countLoc(input.beforeCode),
    },
    after: {
      bytes: afterBytes,
      formatted: formatBytes(afterBytes),
      loc: countLoc(input.afterCode),
    },
    delta: {
      bytes: afterBytes - beforeBytes,
      loc: countLoc(input.afterCode) - countLoc(input.beforeCode),
    },
    jods: {
      version: jods.version,
      entries: jods.entries.map((entry) => ({
        subpath: entry.subpath,
        bytes: entry.bytes,
        formatted: entry.formatted,
      })),
      totalBytes: jods.totalBytes,
      totalFormatted: jods.totalFormatted,
    },
    baseline,
  };
}
