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

type Sizes = { version: string; adds: Record<string, number>; entries: Record<string, number> };

/** Measured sizes. The build copies this file next to the compiled code. */
function readSizes(): Sizes {
  const places = ["./sizes.json", "../../../bench/sizes.json"].map(
    (place) => new URL(place, import.meta.url)
  );
  const file = places.find((place) => existsSync(place));
  if (!file) throw new Error("sizes.json is missing. Build packages/mcp again.");
  return JSON.parse(readFileSync(file, "utf8")) as Sizes;
}

const { version: SIZES_VERSION, adds: ADDS, entries: SIZES } = readSizes();

const sizeOf = (bytes: number) => ({ bytes, formatted: formatBytes(bytes) });

/** Gzip size of each whole entry, as size-limit measures it (esbuild minify + gzip). */
export const SIZE_LIMIT_REFERENCE = {
  version: SIZES_VERSION,
  method: "size-limit: esbuild minify and gzip of a production import",
  entries: {
    ...Object.fromEntries(
      SUBPATHS.filter((subpath) => subpath !== "jods").map((subpath) => [
        subpath,
        sizeOf(SIZES[subpath]),
      ])
    ),
    jods: {
      storeBytes: SIZES.store,
      storeFormatted: formatBytes(SIZES.store),
      fullMainBytes: SIZES.jods,
      fullMainFormatted: formatBytes(SIZES.jods),
    },
  } as Record<string, ReturnType<typeof sizeOf>> & {
    jods: {
      storeBytes: number;
      storeFormatted: string;
      fullMainBytes: number;
      fullMainFormatted: string;
    };
  },
};

/** "about 4.89 kB: store 3.32 kB, jods/element adds 1.57 kB". Whole entries share code, so they do not add up. */
export function productionSizes(subpaths: string[]): string {
  const added = subpaths.filter((subpath) => subpath !== "jods");
  const store = `store ${formatBytes(SIZES.store)}`;
  if (!added.length) return store;
  const total = added.reduce((sum, subpath) => sum + ADDS[subpath], SIZES.store);
  const parts = added.map((subpath) => `${subpath} adds ${formatBytes(ADDS[subpath])}`);
  return `about ${formatBytes(total)}: ${[store, ...parts].join(", ")}`;
}

const UNBUNDLED_NOTE = `sizeLimit is what an app pays in a production build: ${SIZE_LIMIT_REFERENCE.entries.jods.storeFormatted} for { store }, ${SIZE_LIMIT_REFERENCE.entries.jods.fullMainFormatted} for all of jods. totalBytes is larger: the unbundled dist files, not minified together, with exports you do not use.`;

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
      entries[subpath] = SIZE_LIMIT_REFERENCE.entries[subpath];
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
    method: "unbundled: zlib.gzipSync of each published dist file, including local chunks",
    note: UNBUNDLED_NOTE,
    entries: entries.map(({ subpath, bytes, formatted }) => ({ subpath, bytes, formatted })),
    totalBytes,
    totalFormatted: formatBytes(totalBytes),
    sizeLimit: sizeLimitFor(requested),
  };
}
