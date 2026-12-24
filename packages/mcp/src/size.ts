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

/** CI size-limit gzip figures for jods@4.0.0 (esbuild minify + gzip of one import). */
export const SIZE_LIMIT_REFERENCE = {
  version: "4.0.0",
  method:
    "size-limit: esbuild minify and gzip of a production import from the published entry",
  entries: {
    jods: {
      storeBytes: 4953,
      storeFormatted: formatBytes(4953),
      fullMainBytes: 6704,
      fullMainFormatted: formatBytes(6704),
    },
    "jods/history": { bytes: 3358, formatted: formatBytes(3358) },
    "jods/persist": { bytes: 4500, formatted: formatBytes(4500) },
    "jods/persist/adapters": { bytes: 1520, formatted: formatBytes(1520) },
    "jods/persist/local": { bytes: 1065, formatted: formatBytes(1065) },
    "jods/persist/session": { bytes: 747, formatted: formatBytes(747) },
    "jods/persist/indexeddb": { bytes: 1098, formatted: formatBytes(1098) },
    "jods/sync": { bytes: 5283, formatted: formatBytes(5283) },
    "jods/stream": { bytes: 3282, formatted: formatBytes(3282) },
    "jods/element": { bytes: 1994, formatted: formatBytes(1994) },
    "jods/react": { bytes: 10201, formatted: formatBytes(10201) },
    "jods/preact": { bytes: 9924, formatted: formatBytes(9924) },
    "jods/react-router": { bytes: 12947, formatted: formatBytes(12947) },
    "jods/remix": { bytes: 12920, formatted: formatBytes(12920) },
    "jods/zod": { bytes: 100, formatted: formatBytes(100) },
    "jods/h": { bytes: 398, formatted: formatBytes(398) },
    "jods/html": { bytes: 3098, formatted: formatBytes(3098) },
    "jods/list": { bytes: 554, formatted: formatBytes(554) },
    "jods/batch": { bytes: 1729, formatted: formatBytes(1729) },
    "jods/i18n": { bytes: 624, formatted: formatBytes(624) },
  },
} as const;

const UNBUNDLED_NOTE =
  "totalBytes is zlib.gzipSync of each published dist file, including local ESM chunks. These are unbundled chunk estimates: files are not minified into one production import, and gzip is applied per file. size-limit tree-shakes and minifies, so `{ store }` is 4.95 kB and the full main entry is 6.70 kB. The unbundled jods main entry is larger (about 12.00 kB) because unused exports and separate chunks remain. Use sizeLimit for production bundle comparisons.";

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
