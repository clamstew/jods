// Shared by the scripts in this folder.
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, rmdirSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

export const here = import.meta.dirname;
export const versions = ["jods", "preact", "lit-html", "react"];
/** A side question: is jods better with a second, shorter way to write a component? */
export const allVersions = [...versions, "jods-both"];
/** Another one: do agents need fewer tokens when the package has AGENTS.d.ts? Both are jods 4.7.0. */
export const pageVersions = ["jods-npm", "jods-page"];
export const tasks = ["packing", "orders", "timers"];
/** Tasks that measure once whether a guide helps with apps that it does not know. See README.md. */
export const newTasks = ["camp", "repairs", "bikes", "concert"];
/** The same jods from npm, without and with the guide for agents, on the new tasks. No GUIDE.md. */
export const roundVersions = ["jods-without", "jods-with"];
/** Only for solutions/: no library at all. */
export const proofVersions = ["plain"];

// Everything that is made here goes outside of the repository.
export const work = resolve(process.env.AGENT_BENCH_DIR ?? join(tmpdir(), "agent-bench"));
export const cache = join(work, "cache");
export const ledgerFile = join(work, "runs.json");

export const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));
export const writeJson = (file, data) =>
  writeFileSync(file, JSON.stringify(data, null, 2) + "\n");
export const readLedger = () => (existsSync(ledgerFile) ? readJson(ledgerFile) : []);

const config = readJson(join(here, "templates/versions.json"));

/** The template of one version, without node_modules. */
export function writeTemplate(version, folder) {
  const { dependencies = {}, devDependencies = {}, main, jsxImportSource, extends: base } = config[version];
  const shared = join(here, "templates/shared");
  mkdirSync(folder, { recursive: true });
  cpSync(shared, folder, { recursive: true });
  if (base) cpSync(join(here, "templates", base), folder, { recursive: true });
  const own = join(here, "templates", version);
  if (existsSync(own)) cpSync(own, folder, { recursive: true });

  const index = join(folder, "index.html");
  writeFileSync(index, readFileSync(index, "utf8").replace("MAIN", main));

  writeJson(join(folder, "package.json"), {
    name: "app",
    private: true,
    type: "module",
    scripts: { dev: "vite", build: "vite build", check: "tsc --noEmit" },
    dependencies,
    devDependencies: Object.fromEntries(
      Object.entries({ ...devDependencies, ...config.tools }).sort()
    ),
  });

  if (jsxImportSource) {
    const tsconfig = readJson(join(folder, "tsconfig.json"));
    Object.assign(tsconfig.compilerOptions, { jsx: "react-jsx", jsxImportSource });
    writeJson(join(folder, "tsconfig.json"), tsconfig);
  }
}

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
  const given = join(here, "tasks", taskOf(solution), "files");
  if (existsSync(given)) cpSync(given, folder, { recursive: true });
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
