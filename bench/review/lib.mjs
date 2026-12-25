// Shared by the scripts in this folder.
import { cpSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { cache, here as agents, writeTemplate } from "../agents/lib.mjs";
import { edits } from "./bugs.mjs";

export const here = import.meta.dirname;
export const appsFolder = join(here, "apps");
export const versions = ["jods", "preact", "react"];
/** "packing" is left out: no app with jods passed all of its tests, see pick.mjs. */
export const tasks = ["orders", "timers"];
export const appName = (version, task, at) => `${version}-${task}-${at}`;
export const apps = tasks.flatMap((task) =>
  versions.flatMap((version) => [1, 2].map((at) => ({ name: appName(version, task, at), version, task })))
);

/** An app with these bugs, ready to build. */
export function place(folder, { name, version, task }, bugIds) {
  rmSync(folder, { recursive: true, force: true });
  writeTemplate(version, folder);
  rmSync(join(folder, "GUIDE.md"), { force: true });
  cpSync(join(appsFolder, name), join(folder, "src"), { recursive: true });
  const taskFolder = join(agents, "tasks", task);
  cpSync(join(taskFolder, "TASK.md"), join(folder, "TASK.md"));
  if (task === "orders") cpSync(join(taskFolder, "files"), folder, { recursive: true });
  symlinkSync(join(cache, version, "node_modules"), join(folder, "node_modules"));
  for (const id of bugIds) {
    for (const [file, from, to] of edits[name][id]) {
      const path = join(folder, "src", file);
      const before = readFileSync(path, "utf8");
      if (before.split(from).length !== 2) throw new Error(`${name}, ${id}: not found once: ${from}`);
      writeFileSync(path, before.replace(from, () => to));
    }
  }
}
