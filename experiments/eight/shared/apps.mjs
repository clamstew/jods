// The board of experiments/seven/app, as a folder with a main.ts like the other apps
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"; import { join } from "node:path"; import { root, work } from "../mutants.mjs";
export function shared(name) {
  if (name === "server") return join(import.meta.dirname, "server");
  const to = join(work, "shared/src/board"); mkdirSync(to, { recursive: true });
  writeFileSync(join(to, "main.ts"), readFileSync(join(root, "experiments/seven/app/board.js"), "utf8") + 'document.querySelector("#app")!.append(document.createElement("team-board"));\n');
  return to;
}
