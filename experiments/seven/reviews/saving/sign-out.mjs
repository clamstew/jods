import { createRequire } from "node:module";
import { serve, map } from "./serve-pages.mjs";
const { chromium } = createRequire("/")("playwright");
const page = (from) => `<!doctype html>${map}<body><button id=a>write</button><button id=b>sign out</button><button id=c>sign out, flushed</button><p id=p></p><script type=module>
import { store, flush } from "jods"; import { persist } from "${from}";
const app = store({ user: "Ann", mail: "" }); persist(app, "app");
a.onclick = () => { app.mail = "a secret"; };
b.onclick = () => { app.user = null; localStorage.clear(); location.reload(); };
c.onclick = () => { app.user = null; flush(); localStorage.clear(); location.reload(); };
p.textContent = JSON.stringify(app);
</script>`;
const s = await serve({ "/small": page("jods/persist"), "/live": page("jods/live") });
const b = await chromium.launch();
for (const p of ["small", "live"]) for (const how of ["b", "c"]) {
  const c = await b.newContext(), t = await c.newPage();
  await t.goto(`${s.url}/${p}`); await t.click("#a"); await t.waitForTimeout(50);
  await Promise.all([t.waitForNavigation(), t.click("#" + how)]); await t.waitForTimeout(200);
  console.log(p, how, "page shows", await t.textContent("#p"), "| storage", (await t.evaluate(() => Object.values(localStorage).join("|"))).replace(/\s+/g, " ").slice(0, 200));
  await c.close();
}
await b.close(); s.close();
