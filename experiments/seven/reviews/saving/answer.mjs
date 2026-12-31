// Two tabs of an app whose subscriber writes the time of the last change into the same store. How often is it saved in two seconds after one change?
import { createRequire } from "node:module";
import { serve, map, oldMap } from "./serve-pages.mjs";
const { chromium } = createRequire("/")("playwright");
const page = (from, m) => `<!doctype html>${m}<body><button id=a>write</button><p id=p></p><script type=module>
import { store, onUpdate, json } from "jods"; import { persist } from "${from}";
let n = 0; const set = Storage.prototype.setItem; Storage.prototype.setItem = function (...a) { n++; return set.apply(this, a); }; window.writes = () => n;
const doc = store({ title: "", at: 0 }); persist(doc, "doc");
let title = doc.title;
onUpdate(doc, () => { json(doc); doc.at = Date.now() + Math.random(); });
a.onclick = () => { doc.title += "x"; };
window.doc = doc;
</script>`;
const s = await serve({ "/7": page("jods/persist", map), "/7live": page("jods/live", map), "/6": page("jods/persist", oldMap) });
const b = await chromium.launch();
for (const p of ["7", "7live", "6"]) {
  const c = await b.newContext(), one = await c.newPage(), two = await c.newPage();
  await one.goto(`${s.url}/${p}`); await two.goto(`${s.url}/${p}`); await one.waitForTimeout(700);
  const before = await Promise.all([one, two].map((t) => t.evaluate(() => writes())));
  await one.click("#a"); await one.waitForTimeout(2000);
  const after = await Promise.all([one, two].map((t) => t.evaluate(() => writes())));
  console.log(p, "saved before the change:", before, "in the two seconds after it:", after.map((n, i) => n - before[i]));
  await c.close();
}
await b.close(); s.close();
