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
    method: "zlib.gzipSync of published dist files, including local chunks",
    entries,
    totalBytes,
    totalFormatted: formatBytes(totalBytes),
  };
}

export function measureAllKnown(projectDir?: string) {
  return estimateBundleSize({ subpaths: [...SUBPATHS], projectDir });
}
