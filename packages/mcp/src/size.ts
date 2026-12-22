import { existsSync, readFileSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { gzipSync } from "node:zlib";
import { isJodsSubpath, jsPathFor, resolveJods } from "./resolve.js";
import { SUBPATHS, type JodsSubpath } from "./constants.js";
import { formatBytes } from "./format.js";

const IMPORT_RE =
  /(?:from\s*|import\s*\(\s*|import\s+)["'](\.[^"']+)["']/g;

export type SizeEntry = {
  subpath: string;
  bytes: number;
  formatted: string;
  files: string[];
};

/** CI size-limit gzip figures for jods@3.4.0 (esbuild minify + gzip of one import). */
export const SIZE_LIMIT_REFERENCE = {
  version: "3.4.0",
  method:
    "size-limit: esbuild minify and gzip of a production import from the published entry",
  entries: {
    jods: {
      storeBytes: 4866,
      storeFormatted: formatBytes(4866),
      fullMainBytes: 6666,
      fullMainFormatted: formatBytes(6666),
    },
    "jods/history": { bytes: 3738, formatted: formatBytes(3738) },
    "jods/persist": { bytes: 4013, formatted: formatBytes(4013) },
    "jods/persist/adapters": { bytes: 1348, formatted: formatBytes(1348) },
    "jods/persist/local": { bytes: 709, formatted: formatBytes(709) },
    "jods/persist/session": { bytes: 709, formatted: formatBytes(709) },
    "jods/persist/indexeddb": { bytes: 1049, formatted: formatBytes(1049) },
    "jods/sync": { bytes: 4714, formatted: formatBytes(4714) },
    "jods/stream": { bytes: 3271, formatted: formatBytes(3271) },
    "jods/element": { bytes: 2045, formatted: formatBytes(2045) },
    "jods/react": { bytes: 9422, formatted: formatBytes(9422) },
    "jods/preact": { bytes: 9377, formatted: formatBytes(9377) },
    "jods/react-router": { bytes: 12668, formatted: formatBytes(12668) },
    "jods/remix": { bytes: 12432, formatted: formatBytes(12432) },
    "jods/zod": { bytes: 1199, formatted: formatBytes(1199) },
    "jods/h": { bytes: 401, formatted: formatBytes(401) },
    "jods/html": { bytes: 2931, formatted: formatBytes(2931) },
    "jods/list": { bytes: 522, formatted: formatBytes(522) },
    "jods/batch": { bytes: 1776, formatted: formatBytes(1776) },
  },
} as const;

const UNBUNDLED_NOTE =
  "totalBytes is zlib.gzipSync of each published dist file, including local ESM chunks. These are unbundled chunk estimates: files are not minified into one production import, and gzip is applied per file. size-limit tree-shakes and minifies, so `{ store }` is 4.87 kB and the full main entry is 6.67 kB. The unbundled jods main entry is larger (about 11.57 kB) because unused exports and separate chunks remain. Use sizeLimit for production bundle comparisons.";

function collectLocalFiles(entry: string, seen = new Set<string>()): string[] {
  const abs = normalize(entry);
  if (seen.has(abs) || !existsSync(abs)) return [];
  seen.add(abs);
  const code = readFileSync(abs, "utf8");
  const dir = dirname(abs);
  IMPORT_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = IMPORT_RE.exec(code))) {
    const spec = match[1];
    const resolved = normalize(join(dir, spec));
    collectLocalFiles(resolved, seen);
  }
  return [...seen];
}

export function gzipBytes(buf: Buffer | string): number {
  return gzipSync(typeof buf === "string" ? Buffer.from(buf) : buf).length;
}

export function measureSubpath(
  resolvedRoot: ReturnType<typeof resolveJods>,
  subpath: JodsSubpath
): SizeEntry {
  const entry = jsPathFor(resolvedRoot, subpath);
  if (!existsSync(entry)) {
    throw new Error(`Missing built file ${entry}. Build jods first.`);
  }
  const files = collectLocalFiles(entry);
  const bytes = files.reduce(
    (sum, file) => sum + gzipBytes(readFileSync(file)),
    0
  );
  return {
    subpath,
    bytes,
    formatted: formatBytes(bytes),
    files: files.map((file) => file.slice(resolvedRoot.packageRoot.length + 1)),
  };
}

function sizeLimitFor(subpaths: string[]) {
  const entries: Record<string, unknown> = {};
  for (const subpath of subpaths) {
    if (subpath in SIZE_LIMIT_REFERENCE.entries) {
      entries[subpath] =
        SIZE_LIMIT_REFERENCE.entries[
          subpath as keyof typeof SIZE_LIMIT_REFERENCE.entries
        ];
    }
  }
  return {
    version: SIZE_LIMIT_REFERENCE.version,
    method: SIZE_LIMIT_REFERENCE.method,
    entries,
  };
}

export function estimateBundleSize(input: {
  subpaths?: string[];
  projectDir?: string;
}) {
  const requested = input.subpaths?.length ? input.subpaths : ["jods"];
  const resolved = resolveJods(input.projectDir);
  const entries: SizeEntry[] = [];
  for (const subpath of requested) {
    if (!isJodsSubpath(subpath)) {
      throw new Error(`Unknown subpath "${subpath}".`);
    }
    entries.push(measureSubpath(resolved, subpath));
  }
  const uniqueFiles = new Set<string>();
  for (const entry of entries) {
    for (const file of entry.files) uniqueFiles.add(file);
  }
  let totalBytes = 0;
  for (const rel of uniqueFiles) {
    totalBytes += gzipBytes(readFileSync(join(resolved.packageRoot, rel)));
  }
  return {
    version: resolved.version,
    method:
      "unbundled ESM chunk estimate: zlib.gzipSync of each published dist file, including local chunks",
    note: UNBUNDLED_NOTE,
    entries,
    totalBytes,
    totalFormatted: formatBytes(totalBytes),
    sizeLimit: sizeLimitFor(requested),
  };
}

export function measureAllKnown(projectDir?: string) {
  return estimateBundleSize({ subpaths: [...SUBPATHS], projectDir });
}
