// Shared by the scripts in this folder.
import {
  cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, rmdirSync, symlinkSync, writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

export const here = import.meta.dirname;
export const versions = ["jods", "preact", "lit-html", "react"];
/** A side question: is jods better with a second, shorter way to write a component? */
export const allVersions = [...versions, "jods-both", "svelte", "vue", "angular", "solid", "jods-seven", "jods-seven-h", "jods-eight", "jods-told", "jods-one"];
/** Another one: do agents need fewer tokens when the package has AGENTS.d.ts? Both are jods 4.7.0. */
export const pageVersions = ["jods-npm", "jods-page"];
export const tasks = ["packing", "orders", "timers"];
/** Only for solutions/: no library at all. */
export const proofVersions = ["plain"];

// Everything that is made here goes outside of the repository.
export const work = resolve(process.env.AGENT_BENCH_DIR ?? join(tmpdir(), "agent-bench"));
export const cache = join(work, "cache");
export const ledgerFile = join(work, "runs.json");
/** Builders work here, away from other temporary files. Nothing of ours may be above it. */
export const apps = resolve(process.env.AGENT_BENCH_APPS ?? "/srv/apps");

export const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));
export const writeJson = (file, data) =>
  writeFileSync(file, JSON.stringify(data, null, 2) + "\n");
/** Versions, tasks and order of a round, written before its first run. */
export const readRound = (number) => readJson(join(here, "rounds", `${number}.json`));
/** What happened in a round: its runs in their order, and why it was cut off, if it was. */
export const roundFile = join(work, "round.json");
export const readLedger = () => (existsSync(ledgerFile) ? readJson(ledgerFile) : []);

const config = readJson(join(here, "templates/versions.json"));

/** The rounds of #486: jods before and after a change, on tasks that measure once. No GUIDE.md. */
const rounds = readdirSync(join(here, "rounds")).filter((name) => name.endsWith(".json")).sort().map((name) => readJson(join(here, "rounds", name)));
export const newTasks = rounds.flatMap(({ tasks }) => tasks);
export const roundVersions = rounds.flatMap(({ versions }) => versions);
for (const { versions, jods } of rounds)
  for (const version of versions) config[version] = { extends: "plain", dependencies: { jods }, main: "main.ts" };

/** A folder for one builder. It has a parent of its own, so that "../" shows no other app. */
export function newFolder() {
  mkdirSync(apps, { recursive: true });
  return mkdtempSync(join(mkdtempSync(join(apps, "/")), "app-"));
}

/** A folder for things that builders must not find, such as tests and their results. */
export function hiddenFolder(name) {
  mkdirSync(work, { recursive: true });
  return mkdtempSync(join(work, name));
}

/** The template of one version, without node_modules. */
export function writeTemplate(version, folder) {
  const { dependencies = {}, devDependencies = {}, main, jsxImportSource, compilerOptions, check, cli, extends: base } = config[version];
  const shared = join(here, "templates/shared");
  mkdirSync(folder, { recursive: true });
  // Angular has a build tool of its own, and brings all its files.
  if (!cli) cpSync(shared, folder, { recursive: true });
  if (base) cpSync(join(here, "templates", base), folder, { recursive: true });
  const own = join(here, "templates", version);
  if (existsSync(own)) cpSync(own, folder, { recursive: true });

  if (!cli) {
    const index = join(folder, "index.html");
    writeFileSync(index, readFileSync(index, "utf8").replace("MAIN", main));
  }

  writeJson(join(folder, "package.json"), {
    name: "app",
    private: true,
    type: "module",
    scripts: { dev: cli?.dev ?? "vite", build: cli?.build ?? "vite build", check: checkCommand(version).join(" ") },
    dependencies,
    devDependencies: Object.fromEntries(
      Object.entries({ ...(cli ? {} : config.tools), ...devDependencies }).sort()
    ),
  });

  if (jsxImportSource || compilerOptions) {
    const tsconfig = readJson(join(folder, "tsconfig.json"));
    Object.assign(tsconfig.compilerOptions, jsxImportSource ? { jsx: "react-jsx", jsxImportSource } : compilerOptions);
    writeJson(join(folder, "tsconfig.json"), tsconfig);
  }
  usePlugin(version, folder);
}

/** Puts the Vite plugin of a library into vite.config.ts, for those that have one. */
function usePlugin(version, folder) {
  const { plugin } = config[version];
  if (!plugin) return;
  const file = join(folder, "vite.config.ts");
  const before = readFileSync(file, "utf8");
  const after = before
    .replace("defineConfig({ plugins: [", () => `defineConfig({ plugins: [${plugin.call}, `)
    .replace("defineConfig({})", () => `defineConfig({ plugins: [${plugin.call}] })`)
    .replace(/^import /m, () => `${plugin.import}\nimport `);
  if (!after.includes(`[${plugin.call}`)) throw new Error(`No place for the plugin in ${file}`);
  writeFileSync(file, after);
}

/** The files that a task brings, such as API.md. */
export function writeTaskFiles(version, task, folder) {
  const files = join(here, "tasks", task, "files");
  if (!existsSync(files)) return;
  const { cli } = config[version];
  cpSync(files, folder, { recursive: true, filter: (path) => !cli || !path.endsWith("vite.config.ts") });
  if (!cli && existsSync(join(files, "vite.config.ts"))) usePlugin(version, folder);
}

/** For a library with a build tool of its own: its build command, and where it puts the app. */
export const ownBuild = (version) => config[version].cli;

/** The command of `npm run check`, as a list. */
export const checkCommand = (version) => (config[version].cli?.check ?? config[version].check ?? "tsc --noEmit").split(" ");

/** "packing" for "preact/packing-followup" and for "lit-html/packing-unusual". */
export const taskOf = (solution) => solution.split("/")[1].replace(/-(followup|unusual)$/, "");

/** Puts a solution such as "preact/packing" into a folder that can be built, and changes its text. */
export function placeSolution(folder, solution, edits = []) {
  const [version] = solution.split("/");
  const modules = join(cache, version, "node_modules");
  rmSync(folder, { recursive: true, force: true });
  writeTemplate(version, folder);
  symlinkSync(modules, join(folder, "node_modules"));
  rmSync(join(folder, "GUIDE.md"), { force: true });
  writeTaskFiles(version, taskOf(solution), folder);
  cpSync(join(here, "solutions", solution), join(folder, "src"), { recursive: true });
  for (const [file, from, to] of edits) {
    const path = join(folder, "src", file);
    const before = readFileSync(path, "utf8");
    if (before.split(from).length !== 2) throw new Error(`${solution}/${file}: not found once: ${from}`);
    writeFileSync(path, before.replace(from, () => to));
  }
}

export function pick(value, allowed, name) {
  if (allowed.includes(value)) return value;
  console.error(`${name}: use one of ${allowed.join(", ")}`);
  process.exit(1);
}

/** Changes the list of runs. Several scripts may do that at the same time. */
export function changeLedger(change) {
  const lock = `${ledgerFile}.lock`;
  for (let tries = 0; ; tries++) {
    try {
      mkdirSync(lock);
      break;
    } catch (error) {
      if (error.code !== "EEXIST" || tries > 100) throw error;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);
    }
  }
  try {
    const ledger = readLedger();
    change(ledger);
    writeJson(ledgerFile, ledger);
  } finally {
    rmdirSync(lock);
  }
}
