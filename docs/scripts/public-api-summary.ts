/**
 * Build a compact public-API section for llms.txt from package.json exports
 * and the corresponding TypeScript entry files. Keeps the LLM index current
 * without a heavy llm-min.txt pipeline.
 *
 * Imported by docusaurus.config.ts at build time.
 */
import { formatSize } from "../../scripts/sizes/text.mjs";
import fs from "node:fs";
import path from "node:path";

const REPO_ROOT = path.resolve(__dirname, "../..");
const SRC_ROOT = path.join(REPO_ROOT, "src");

/** Map package export subpaths to source entry files. */
const ENTRY_FILES: Record<string, string> = {
  ".": "index.ts",
  "./react": "react-integration.ts",
  "./preact": "preact-integration.ts",
  "./zod": "zod.ts",
  "./history": "history/index.ts",
  "./persist": "persist/index.ts",
  "./persist/adapters": "persist-adapters.ts",
  "./persist/filter": "persist/filter.ts",
  "./persist/local": "persist/local.ts",
  "./persist/session": "persist/session.ts",
  "./persist/indexeddb": "persist/indexeddb.ts",
  "./sync": "sync/index.ts",
  "./sync/protect": "sync/protect.ts",
  "./stream": "stream/index.ts",
  "./element": "element/index.ts",
  "./h": "h/index.ts",
  "./html": "html/index.ts",
  "./html/hydrate": "html/hydrate.ts",
  "./list": "list/index.ts",
  "./batch": "batch/index.ts",
  "./diff": "diff/index.ts",
  "./i18n": "i18n/index.ts",
  "./context": "context/index.ts",
};

const SKIP_EXPORT_NAMES = new Set([
  "default",
]);

function toImportPath(exportKey: string): string {
  return exportKey === "." ? "jods" : `jods/${exportKey.slice(2)}`;
}

function stripComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:])\/\/.*$/gm, "$1");
}

function splitExportNames(raw: string, { includeTypes = false } = {}): string[] {
  return raw
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .flatMap((part) => {
      const isTypeOnly = /^type\s+/.test(part) || /^typeof\s+/.test(part);
      if (isTypeOnly && !includeTypes) return [];
      const cleaned = part
        .replace(/^type\s+/, "")
        .replace(/^typeof\s+/, "")
        .trim();
      const asMatch = cleaned.match(/\bas\s+([A-Za-z0-9_$]+)$/);
      const name = asMatch ? asMatch[1] : cleaned.split(/\s+/)[0];
      if (!name || SKIP_EXPORT_NAMES.has(name)) return [];
      return [name];
    });
}

/**
 * Collect public value export names from an entry, following `export *`
 * through local barrels so the list stays accurate as APIs move.
 */
function collectExports(
  entryRelPath: string,
  visited: Set<string> = new Set()
): Set<string> {
  const absPath = path.join(SRC_ROOT, entryRelPath);
  if (visited.has(absPath) || !fs.existsSync(absPath)) {
    return new Set();
  }
  visited.add(absPath);

  const source = stripComments(fs.readFileSync(absPath, "utf8"));
  const names = new Set<string>();
  const dir = path.dirname(absPath);

  const starRe = /export\s+\*\s+from\s+["']([^"']+)["']/g;
  let match: RegExpExecArray | null;
  while ((match = starRe.exec(source))) {
    const target = resolveLocalModule(dir, match[1]);
    if (!target) continue;
    const rel = path.relative(SRC_ROOT, target);
    for (const name of collectExports(rel, visited)) {
      names.add(name);
    }
  }

  const namedFromRe =
    /export\s+(?:type\s+)?\{([^}]+)\}\s+from\s+["']([^"']+)["']/g;
  while ((match = namedFromRe.exec(source))) {
    // Skip pure type re-exports for a compact runtime-focused list.
    if (/^export\s+type\s+\{/.test(match[0])) continue;
    for (const name of splitExportNames(match[1])) {
      names.add(name);
    }
  }

  const namedLocalRe = /export\s+(?:type\s+)?\{([^}]+)\}(?!\s*from)/g;
  while ((match = namedLocalRe.exec(source))) {
    if (/^export\s+type\s+\{/.test(match[0])) continue;
    for (const name of splitExportNames(match[1])) {
      names.add(name);
    }
  }

  const declRe =
    /export\s+(?:async\s+)?(?:function|class|const|let|var|enum)\s+([A-Za-z0-9_$]+)/g;
  while ((match = declRe.exec(source))) {
    if (!SKIP_EXPORT_NAMES.has(match[1])) {
      names.add(match[1]);
    }
  }

  const destructureRe = /export\s+const\s+\{([^}]+)\}\s*=/g;
  while ((match = destructureRe.exec(source))) {
    for (const name of splitExportNames(match[1])) {
      names.add(name);
    }
  }

  return names;
}

function isFile(candidate: string): boolean {
  try {
    return fs.statSync(candidate).isFile();
  } catch {
    return false;
  }
}

function resolveLocalModule(fromDir: string, spec: string): string | null {
  if (!spec.startsWith(".")) return null;
  const base = path.resolve(fromDir, spec);
  const candidates = [
    `${base}.ts`,
    `${base}.tsx`,
    `${base}.js`,
    path.join(base, "index.ts"),
    path.join(base, "index.tsx"),
    path.join(base, "index.js"),
    base, // only if it is already a file
  ];
  return candidates.find((candidate) => isFile(candidate)) ?? null;
}

export function buildPublicApiRootContent(): string {
  const pkg = JSON.parse(
    fs.readFileSync(path.join(REPO_ROOT, "package.json"), "utf8")
  ) as { exports?: Record<string, unknown> };
  const exportKeys = Object.keys(pkg.exports || {});
  const { store, adds } = JSON.parse(
    fs.readFileSync(path.join(REPO_ROOT, "bench/sizes.json"), "utf8")
  ) as { store: number; adds: Record<string, number> };

  const lines = [
    `Optional modules are separate import paths so unused features add 0 bytes. store is ${formatSize(store)} gzip. What a feature adds to it: https://jods.run/bundle-size`,
    `Web Components markup: use jods/html (adds ${formatSize(adds["jods/html"])} gzip) by default. Use jods/h (adds ${formatSize(adds["jods/h"])} gzip) only when bundle size matters most, because it makes new elements on each render. Use plain jods/element (adds ${formatSize(adds["jods/element"])} gzip) for hand-written DOM.`,
    "JodsElement.signal is a lazy connect-scoped AbortSignal. It aborts on disconnect and a reconnect gets a fresh signal. Read it in onconnect() or an event handler.",
    "JodsElement.render() auto-tracks jods store reads. Explicit store / stores remain supported.",
    "JodsElement.render() may return a Node or Node[] (for example h(...)). The element mounts that value into this.root. undefined keeps an imperative paint. null / false clear children.",
    "Prefer MyEl.define(tag) after the class body (zero ordering footgun). static { this.define(tag); } also works below static props and static shadow; development warns if reversed. Both return the subclass constructor (no-op if already registered).",
    "Optional static hydrate = true adopts matching Light DOM or open Declarative Shadow DOM on connect when html comes from jods/html/hydrate, attaches @event handlers, and patches those nodes in place. A structure mismatch falls back to a fresh render. Pair open DSD with static shadow = true; development warns if an open shadowRoot exists without it. Apps that import html from jods/html pay no extra bytes.",
    `Optional keyed lists: import reconcileList from jods/list (adds ${formatSize(adds["jods/list"])} gzip). Keep markup order above; add jods/list only when rows need stable DOM identity.`,
    "jods/history history() makes one step of what someone types into a field. It accepts throttleMs to coalesce rapid mutations into one trailing entry per window. canUndo, canRedo, currentIndex, and entries are reactive (JodsElement.render, computed, onUpdate).",
    "JodsElement supports plain-object static props for parent-to-child fields and observed attributes.",
    "Homepage comparison table (jods vs Zustand/Redux/Preact Signals): https://jods.run/",
    "What costs least at run time: change the part you mean (store.votes[id]++, store.items.push(x)); copying the parent renders every reader. Several writes in one event are already one render, so use batch() only when onUpdate, history, sync or subscribe listens. Do not call json(store) in render(). history(store) makes one undo step of typed text. Full table: /guides/performance-best-practices",
    "Local stdio MCP server: packages/mcp (bin jods-mcp; not on npm yet). Tools: get_jods_api, get_jods_example, recommend_jods_pattern, plan_jods_setup, check_jods_usage, estimate_bundle_size, compare_migration_size. Resource: jods://llms.txt. Docs: /tutorials/llm-portal#jods-mcp",
    "",
    "### Public API (import paths)",
    "",
  ];

  for (const exportKey of exportKeys) {
    const entry = ENTRY_FILES[exportKey];
    if (!entry) continue;
    const importPath = toImportPath(exportKey);
    const names = [...collectExports(entry)].sort((a, b) =>
      a.localeCompare(b)
    );
    if (names.length === 0) continue;
    lines.push(
      `- \`${importPath}\`: ${names.map((n) => `\`${n}\``).join(", ")}`
    );
  }

  lines.push("");
  return lines.join("\n");
}
