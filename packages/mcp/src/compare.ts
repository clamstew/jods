import { countLoc, formatBytes } from "./format.js";
import { gzipBytes, estimateBundleSize } from "./size.js";

export type BaselineId =
  | "react-zustand"
  | "react-redux-toolkit"
  | "lit"
  | "preact-signals";

/**
 * Versioned production runtime baselines.
 *
 * Measured with esbuild `--bundle --minify --format=esm --platform=browser
 * --define:process.env.NODE_ENV=production`, then `gzip -c`. These are
 * minified+gzipped browser bundles, not unbundled `package.json` `main` files.
 *
 * Sources:
 * - Local esbuild production bundles of the listed package versions (2026-12-20).
 * - Bundlephobia package gzip figures for the same versions (Lit 5.99 kB for
 *   lit@3.3.1; @reduxjs/toolkit@2.8.2 13.04 kB; react-redux@9.2.0 3.75 kB).
 * - Bundlephobia `react-dom` main is a stub (~1.5 kB) and is not used.
 */
const REFERENCE_TABLE: Record<
  BaselineId,
  {
    label: string;
    version: string;
    gzipBytes: number;
    packages: string[];
    note: string;
  }
> = {
  "react-zustand": {
    label: "React + Zustand",
    version: "react@19.3.1 + react-dom@19.3.1 + zustand@5.1.0",
    gzipBytes: 69259,
    packages: ["react", "react-dom", "zustand"],
    note: "Versioned reference baseline: esbuild production bundle of react-dom/client + react + zustand create, minified and gzipped (69259 B). Includes the React DOM runtime.",
  },
  "react-redux-toolkit": {
    label: "React + Redux Toolkit",
    version:
      "react@19.3.1 + react-dom@19.3.1 + @reduxjs/toolkit@2.8.2 + react-redux@9.2.0",
    gzipBytes: 73431,
    packages: ["react", "react-dom", "@reduxjs/toolkit", "react-redux"],
    note: "Versioned reference baseline: esbuild production bundle of react-dom/client + react + @reduxjs/toolkit configureStore + react-redux Provider, minified and gzipped (73431 B). Includes the React DOM runtime.",
  },
  lit: {
    label: "Lit",
    version: "lit@3.3.1",
    gzipBytes: 5835,
    packages: ["lit"],
    note: "Versioned reference baseline: esbuild production bundle of lit LitElement + html, minified and gzipped (5835 B). Bundlephobia lit@3.3.1 reports 5999 B gzip.",
  },
  "preact-signals": {
    label: "Preact + Signals",
    version: "preact@11.3.0 + @preact/signals@2.1.0",
    gzipBytes: 7932,
    packages: ["preact", "@preact/signals"],
    note: "Versioned reference baseline: esbuild production bundle of preact render + @preact/signals signal, minified and gzipped (7932 B).",
  },
};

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
    const ref = REFERENCE_TABLE[input.baseline];
    baseline = {
      id: input.baseline,
      source: "versioned-reference-table" as const,
      label: ref.label,
      version: ref.version,
      packages: ref.packages,
      bytes: ref.gzipBytes,
      formatted: formatBytes(ref.gzipBytes),
      note: ref.note,
    };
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
      method: jods.method,
      note: jods.note,
      entries: jods.entries.map((entry) => ({
        subpath: entry.subpath,
        bytes: entry.bytes,
        formatted: entry.formatted,
      })),
      totalBytes: jods.totalBytes,
      totalFormatted: jods.totalFormatted,
      sizeLimit: jods.sizeLimit,
    },
    baseline,
  };
}
