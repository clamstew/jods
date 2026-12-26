// Did the check get anywhere? The steps it took in an app, and what it asked the server: node measure/reach.mjs <id>... [--seed n]
import { readFileSync } from "node:fs"; import { join } from "node:path"; import { Checker, checkApp, launch } from "../lib/check-app.mjs";
const P = join(import.meta.dirname, ".."), W = join(P, "work"), sets = JSON.parse(readFileSync(join(W, "sets.json"), "utf8")), a = process.argv.slice(2), i = a.indexOf("--seeds"), seeds = i < 0 ? [1] : a.splice(i, 2)[1].split(",").map(Number), b = await launch();
for (const id of a) for (const seed of seeds) { const r = sets.find((s) => s.id === id), x = await checkApp(b, r.dist, { api: join(P, "../../main/bench/agents/tasks/orders/files/vite.config.ts"), walks: 1, seed, shrink: 500 }); console.log(id, "seed", seed, Math.round(x.ms / 1000) + "s", "clicks", JSON.stringify(x.clicks), "sends", x.sends, "gets", x.gets, "found", x.found.map((f) => f.id), "notes", x.notes); }
await b.close();
