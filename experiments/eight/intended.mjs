// node intended.mjs <set> <new set>: the same mistakes, but each next to a change that is meant: a button and a heading have another text.
// `r` is the app with only the change that is meant.
import { cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs"; import { join } from "node:path"; import { work } from "./mutants.mjs";
const [from, to] = process.argv.slice(2), apps = readdirSync(join(work, from)).filter((a) => !a.includes(".")); mkdirSync(join(work, to), { recursive: true }); cpSync(join(work, from, "list.json"), join(work, to, "list.json"));
for (const a of apps) { const dir = join(work, to, a); cpSync(join(work, from, a), dir, { recursive: true }); cpSync(join(dir, "0"), join(dir, "r"), { recursive: true });
  const main = ["Send order", "Send", "Start", "Add", "Change prices", "Undo"], text = readFileSync(join(dir, "0/main.js"), "utf8"), button = main.find((b) => text.includes(`>${b}</button>`)), heading = text.match(/<h([12])>([A-Z][\w ]+)<\/h\1>/)?.[2]; console.log(a, "|", button, "→", button + " now", "|", heading, "→", heading && "My " + heading);
  for (const n of readdirSync(dir).filter((n) => /^([1-9]\d*|r)$/.test(n))) { const f = join(dir, n, "main.js"), t = readFileSync(f, "utf8"); writeFileSync(f, t.replaceAll(`>${button}</button>`, `>${button} now</button>`).replaceAll(`>${heading}</h`, `>My ${heading}</h`)); } }
