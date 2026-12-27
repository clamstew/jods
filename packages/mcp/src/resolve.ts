import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  OLD_SUBPATH_DTS,
  SUBPATH_JS,
  type JodsSubpath,
  SUBPATHS,
} from "./constants.js";

export type ResolvedJods = {
  packageRoot: string;
  distDir: string;
  version: string;
  source: "projectDir" | "cwd" | "released" | "repo";
};

function readVersion(packageRoot: string): string {
  const pkgPath = join(packageRoot, "package.json");
  if (!existsSync(pkgPath)) return "unknown";
  try {
    const pkg = JSON.parse(readFileSync(pkgPath, "utf8")) as { version?: string };
    return pkg.version ?? "unknown";
  } catch {
    return "unknown";
  }
}

function looksLikeJodsRoot(dir: string): boolean {
  return (
    existsSync(join(dir, "package.json")) &&
    (existsSync(join(dir, "dist", "index.d.ts")) ||
      existsSync(join(dir, "dist", "index.js")))
  );
}

function findRepoRoot(start: string): string | null {
  let dir = start;
  for (let i = 0; i < 8; i++) {
    const pkgPath = join(dir, "package.json");
    if (existsSync(pkgPath)) {
      try {
        const pkg = JSON.parse(readFileSync(pkgPath, "utf8")) as { name?: string };
        if (pkg.name === "jods" && looksLikeJodsRoot(dir)) return dir;
      } catch {
        // keep walking
      }
    }
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

function mcpDir(): string {
  return dirname(fileURLToPath(import.meta.url));
}

export function resolveJods(projectDir?: string): ResolvedJods {
  if (projectDir) {
    const root = resolve(projectDir, "node_modules", "jods");
    if (!looksLikeJodsRoot(root)) {
      throw new Error(
        `Could not find jods at ${root}. Install jods in projectDir or omit projectDir to use the local repo dist.`
      );
    }
    return {
      packageRoot: root,
      distDir: join(root, "dist"),
      version: readVersion(root),
      source: "projectDir",
    };
  }

  const cwdInstalled = resolve(process.cwd(), "node_modules", "jods");
  if (looksLikeJodsRoot(cwdInstalled)) {
    return {
      packageRoot: cwdInstalled,
      distDir: join(cwdInstalled, "dist"),
      version: readVersion(cwdInstalled),
      source: "cwd",
    };
  }

  // Prefer the linked repo package when it publishes entries npm does not have yet
  // (for example jods/context before the next release). Otherwise use the released
  // package the examples target.
  const repoLink = resolve(mcpDir(), "../node_modules/jods-repo");
  const released = resolve(mcpDir(), "../node_modules/jods-latest");
  if (looksLikeJodsRoot(repoLink) && looksLikeJodsRoot(released)) {
    try {
      const repoExports = JSON.parse(readFileSync(join(repoLink, "package.json"), "utf8"))
        .exports as Record<string, unknown> | undefined;
      const releasedExports = JSON.parse(readFileSync(join(released, "package.json"), "utf8"))
        .exports as Record<string, unknown> | undefined;
      const ahead = Object.keys(repoExports ?? {}).some((key) => !(key in (releasedExports ?? {})));
      if (ahead) {
        return {
          packageRoot: repoLink,
          distDir: join(repoLink, "dist"),
          version: readVersion(repoLink),
          source: "repo",
        };
      }
    } catch {
      // Fall through to released / repo walk below.
    }
  }
  if (looksLikeJodsRoot(released)) {
    return {
      packageRoot: released,
      distDir: join(released, "dist"),
      version: readVersion(released),
      source: "released",
    };
  }

  const fromMcp = findRepoRoot(mcpDir());
  const fromCwd = findRepoRoot(process.cwd());
  const repo = fromMcp ?? fromCwd;
  if (repo) {
    return {
      packageRoot: repo,
      distDir: join(repo, "dist"),
      version: `${readVersion(repo)} with unreleased changes`,
      source: "repo",
    };
  }

  throw new Error(
    "Could not resolve jods dist/. Pass projectDir with node_modules/jods, run from a jods install, or build the local repo with pnpm build."
  );
}

export function isJodsSubpath(value: string): value is JodsSubpath {
  return (SUBPATHS as readonly string[]).includes(value);
}

export function dtsPathFor(resolved: ResolvedJods, subpath: JodsSubpath): string {
  const next = join(resolved.packageRoot, SUBPATH_JS[subpath].replace(/\.js$/, ".d.ts"));
  return existsSync(next) ? next : join(resolved.packageRoot, OLD_SUBPATH_DTS[subpath]);
}

export function jsPathFor(resolved: ResolvedJods, subpath: JodsSubpath): string {
  return join(resolved.packageRoot, SUBPATH_JS[subpath]);
}

export function findLlmsTxt(projectDir?: string): string | null {
  const candidates: string[] = [];
  if (projectDir) {
    candidates.push(
      join(projectDir, "llms.txt"),
      join(projectDir, "docs", "static", "llms.txt"),
      join(projectDir, "docs", "build", "llms.txt")
    );
  }
  const repo = findRepoRoot(mcpDir()) ?? findRepoRoot(process.cwd());
  if (repo) {
    candidates.push(
      join(repo, "docs", "static", "llms.txt"),
      join(repo, "llms.txt"),
      join(repo, "docs", "build", "llms.txt")
    );
  }
  candidates.push(
    join(process.cwd(), "llms.txt"),
    join(process.cwd(), "docs", "static", "llms.txt"),
    join(process.cwd(), "docs", "build", "llms.txt")
  );
  for (const path of candidates) {
    if (existsSync(path)) return path;
  }
  return null;
}
