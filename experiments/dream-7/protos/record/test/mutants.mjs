// Does the random test see a mistake? node test/mutants.mjs: the library with one mistake each time, 100 sessions per kind
import { spawnSync } from "node:child_process"; import { join } from "node:path";
const mutants = {
  "the last to arrive counts, not the latest": ["time < this.timeOf(node, key) ||", ""],
  "a message with a hole before it is used": ["if (later(from, this.seen)) return false;", ""],
  "undo also takes back what others wrote": ["who(last) != this.me || !still", "!still"],
  "undo of an item others wrote into removes it": ["born(inside2) == time && this.foreign(inside2)", "false"],
  "the clean-up removes pieces it has not read": ["const old = [...pieces];", "const old = Object.keys(localStorage).filter((key) => key.startsWith(start));"],
  "a moved card can stay in both lists": ["records.push(this.record(entry.value, ONLY));", ""],
  "a moved card, only here and not for others": ["value.only == list.id ||", "true ||"],
};
for (const [name, mutant] of Object.entries(mutants)) {
  const { stdout, stderr } = spawnSync(process.execPath, [join(import.meta.dirname, "random.mjs"), "100", "7000"], { encoding: "utf8", env: { ...process.env, MUTANT: JSON.stringify(mutant) } });
  const lines = stdout.split("\n").filter((l) => l.includes(" sessions, wrong")), sum = (re) => lines.reduce((n, l) => n + +(re.exec(l)?.[1] ?? 0), 0);
  console.log(name.padEnd(48), lines.length ? `wrong: ${sum(/wrong: (\d+)/)} of ${sum(/(\d+) sessions/)}, a card in two lists: ${sum(/two lists: (\d+)/)}` : stderr.slice(0, 300));
}
