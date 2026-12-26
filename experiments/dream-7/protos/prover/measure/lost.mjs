// Is it real? Two tabs of a correct app without jods: each starts one timer, then both are opened again. What is left?
import { readFileSync } from "node:fs"; import { join } from "node:path"; import { launch } from "../lib/check-app.mjs"; import { World, serve } from "../lib/world.mjs";
const W = join(import.meta.dirname, "../work"), sets = JSON.parse(readFileSync(join(W, "sets.json"), "utf8")), browser = await launch();
for (const id of ["base-jods-timers", "base-preact-timers", "base-lit-html-timers", "react-timers-1", "react-timers-2"]) {
  const site = await serve(sets.find((s) => s.id === id).dist), w = await World.open({ browser, site }, { second: true });
  for (const [tab, name] of [[1, "Tent"], [2, "Soap"]]) { const c = (await w.controls(tab === 2 ? w.b : w.a)).filter((c) => c.kind === "field" && c.row < 0); await w.act({ tab, do: "type", on: c[0], text: name }); await w.act({ tab, do: "type", on: c[1], text: "5" }); await w.act({ tab, do: "press", key: "Enter" }); await w.pass(1500); }
  await w.a.reload(); await w.settle(); console.log(id, "after both tabs started one timer and a reload:", JSON.stringify((await w.see()).rows.map((r) => r.label))); await w.close(); site.close();
}
await browser.close();
