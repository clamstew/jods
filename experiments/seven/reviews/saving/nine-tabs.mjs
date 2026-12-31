// A shop that keeps what was looked at, `jods/persist`. Somebody opens articles in tabs of their own. Each page writes once, when it opens
import { createRequire } from "node:module";
import { serve, map, oldMap } from "./serve-pages.mjs";
const { chromium } = createRequire("/")("playwright");
const page = (from, m) => (url) => `<!doctype html>${m}<body><script type=module>
import { store } from "jods"; import { persist } from "${from}";
let n = 0; const set = Storage.prototype.setItem; Storage.prototype.setItem = function (...a) { n++; return set.apply(this, a); }; window.writes = () => n;
const seen = store({ last: "", pages: [] }); persist(seen, "seen");
const me = "article ${url.searchParams.get("n")}";
seen.last = me; seen.pages.unshift(me);
window.seen = seen;
</script>`;
const s = await serve({ "/7": page("jods/persist", map), "/7live": page("jods/live", map), "/6": page("jods/persist", oldMap) });
const b = await chromium.launch();
for (const [p, tabs] of [["7", 8], ["7", 9], ["7", 12], ["7live", 9], ["6", 9]]) {
  const c = await b.newContext(), all = [];
  for (let i = 1; i <= tabs; i++) { const t = await c.newPage(); await t.goto(`${s.url}/${p}?n=${i}`); all.push(t); await t.waitForTimeout(150); }
  const before = await Promise.all(all.map((t) => t.evaluate(() => writes())));
  await all[0].waitForTimeout(2000);
  const after = await Promise.all(all.map((t) => t.evaluate(() => writes())));
  const last = await Promise.all(all.map((t) => t.evaluate(() => seen.last)));
  console.log(p, tabs, "tabs. Saved in two seconds in which nobody does anything:", after.reduce((x, y) => x + y, 0) - before.reduce((x, y) => x + y, 0), "| last:", [...new Set(last)].join(", "), "| pages:", await all[0].evaluate(() => seen.pages.length));
  await c.close();
}
await b.close(); s.close();
