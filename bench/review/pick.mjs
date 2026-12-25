// Takes the apps for the review test from the recorded runs, by a fixed rule:
// of each version and task, the first two runs of the small round that passed all hidden tests, by their start.
//   node bench/review/pick.mjs <folder of the runs>
import { cpSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { appName, appsFolder, tasks, versions } from "./lib.mjs";

const from = process.argv[2];
const read = (file) => JSON.parse(readFileSync(join(from, file), "utf8"));
const runs = read("runs.json");
const inOrder = read("round.json").runs.toSorted((a, b) => a.started.localeCompare(b.started));

for (const task of ["packing", ...tasks]) {
  const chosen = versions.map((version) =>
    inOrder
      .filter((run) => run.version === version && run.task === task)
      .map(({ id }) => runs.find((run) => run.id === id))
      .filter(({ result }) => result.passed === result.total && !result.typeErrors)
      .slice(0, 2)
  );
  if (chosen.some((list) => list.length < 2)) {
    console.log(`${task}: left out. Apps that pass everything: ${versions.map((v, i) => `${v} ${chosen[i].length}`).join(", ")}`);
    continue;
  }
  versions.forEach((version, i) =>
    chosen[i].forEach(({ id }, at) => {
      const to = join(appsFolder, appName(version, task, at + 1));
      rmSync(to, { recursive: true, force: true });
      cpSync(join(from, "results", id, "app/src"), to, { recursive: true });
      console.log(`${appName(version, task, at + 1)}: run ${id}`);
    })
  );
}
