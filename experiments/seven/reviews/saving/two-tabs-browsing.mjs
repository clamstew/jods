// Two tabs. In the first one somebody chooses "dark", and leaves it open. In the second one they choose "light", and go through some pages: each one saves that it was seen
import { createRequire } from "node:module";
import { serve, map, oldMap } from "./serve-pages.mjs";
const { chromium } = createRequire("/")("playwright");
const page = (from, m) => (url) => `<!doctype html>${m}<body><script type=module>
import { store } from "jods"; import { persist } from "${from}";
const look = store({ theme: "auto", seen: [] }); persist(look, "look");
look.seen.push("page ${url.searchParams.get("n")}");
window.look = look;
</script>`;
const s = await serve({ "/7": page("jods/persist", map), "/7live": page("jods/live", map), "/6": page("jods/persist", oldMap) });
const b = await chromium.launch();
for (const p of ["7", "7live", "6"]) {
  const c = await b.newContext(), one = await c.newPage(), two = await c.newPage(), said = [];
  await one.goto(`${s.url}/${p}?n=1`); await one.evaluate(() => { look.theme = "dark"; }); await one.waitForTimeout(200);
  await two.goto(`${s.url}/${p}?n=2`); await two.evaluate(() => { look.theme = "light"; }); await two.waitForTimeout(200);
  for (let i = 3; i < 13; i++) { await two.goto(`${s.url}/${p}?n=${i}`); await two.waitForTimeout(200); said.push(await two.evaluate(() => look.theme)); }
  console.log(p, "theme on the pages after it:", said.join(" "), "| in the first tab:", await one.evaluate(() => look.theme));
  await c.close();
}
await b.close(); s.close();
