// Makes the folder for one builder and prints its prompt.
//   node bench/agents/new-run.mjs jods packing
//   node bench/agents/new-run.mjs --followup <id of a scored run>
import { cpSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import {
  allVersions, cache, changeLedger, here, lookVersions, newTasks, pageVersions, pick, readLedger, roundVersions, tasks, work, writeTaskFiles, writeTemplate,
} from "./lib.mjs";

const [first, second] = process.argv.slice(2);
const followup = first === "--followup";
const parent = followup && readLedger().find((run) => run.id === second);
if (followup && (!parent?.result || parent.kind !== "task")) {
  console.error("Give the id of a task run that is scored already.");
  process.exit(1);
}
const version = followup ? parent.version : pick(first, [...allVersions, ...pageVersions, ...roundVersions, ...lookVersions], "version");
const task = followup ? parent.task : pick(second, [...tasks, ...newTasks], "task");
if (!existsSync(join(cache, version, "node_modules"))) {
  console.error("Run node bench/agents/setup.mjs first.");
  process.exit(1);
}

// The name of the folder says nothing about versions, tasks or tests.
const folder = mkdtempSync(join(tmpdir(), "app-"));
const id = basename(folder).slice(4);
const copy = (from, to = folder) => cpSync(from, to, { recursive: true, verbatimSymlinks: true });
const taskFolder = join(here, "tasks", task);
if (followup) {
  // The next builder starts from what the first one left behind.
  copy(join(work, "results", parent.id, "app"));
  copy(join(taskFolder, "FOLLOWUP.md"), join(folder, "CHANGES.md"));
} else {
  writeTemplate(version, folder);
  copy(join(taskFolder, "TASK.md"), join(folder, "TASK.md"));
  writeTaskFiles(version, task, folder);
}

copy(join(cache, version, "node_modules"), join(folder, "node_modules"));

const names = { preact: "Preact", react: "React", svelte: "Svelte", vue: "Vue", angular: "Angular", solid: "Solid" };
for (const same of ["jods-both", ...pageVersions, ...roundVersions, ...lookVersions]) names[same] = "jods";
const prompt = readFileSync(join(here, followup ? "prompt-followup.md" : "prompt.md"), "utf8")
  // The new tasks name elements by role and label.
  .replace("the `data-testid` names", newTasks.includes(task) ? "the names for the elements" : "$&")
  // These builders get the library and nothing else.
  .replace(/`GUIDE.md` explains the library to use, {library}\./, [...roundVersions, ...lookVersions].includes(version) ? "Use the library {library}." : "$&")
  .replaceAll("{folder}", folder)
  .replaceAll("{library}", names[version] ?? version)
  .replaceAll("{tool}", version === "angular" ? "the Angular CLI" : "Vite");
const promptFile = join(work, `prompt-${id}.txt`);
writeFileSync(promptFile, prompt);

const run = { id, version, task, kind: followup ? "followup" : "task", folder };
if (followup) run.from = parent.id;
changeLedger((ledger) => ledger.push(run));

console.error(`run ${id}: ${version}, ${task}, ${run.kind}\nfolder: ${folder}\nprompt: ${promptFile}\n`);
console.log(prompt);
