// The output of one check, as somebody would see it: node measure/example.mjs <id> <file>
import { readFileSync, writeFileSync } from "node:fs"; import { join } from "node:path"; import { checkApp, launch, print } from "../lib/check-app.mjs";
const W = join(import.meta.dirname, "../work"), r = JSON.parse(readFileSync(join(W, "sets.json"), "utf8")).find((s) => s.id === process.argv[2]), b = await launch(); writeFileSync(join(W, process.argv[3]), print(await checkApp(b, r.dist, { walks: 1, stop: true, shrink: 40000 }))); await b.close();
