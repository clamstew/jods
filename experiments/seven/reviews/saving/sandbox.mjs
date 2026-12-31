// localStorage throws when it is only touched: in a sandboxed iframe (a preview, an embedded widget), and when somebody has blocked cookies
import { createRequire } from "node:module";
import { serve, map, oldMap } from "./serve-pages.mjs";
const { chromium, firefox } = createRequire("/")("playwright");
const page = (from, m) => `<!doctype html>${m}<body><p id=p></p><script type=module>
import { store } from "jods"; import { persist } from "${from}";
const look = store({ n: 1 }), stop = persist(look, "look"); look.n = 2;
parent.postMessage("open " + (stop.open ?? "-") + ", n " + look.n, "*");
</script><script>addEventListener("error", e => parent.postMessage("uncaught: " + e.message, "*"))</script>`;
const outer = (p) => `<!doctype html><body><script>window.said = []; addEventListener("message", e => said.push(e.data))</script><iframe sandbox="allow-scripts" src="${p}"></iframe>`;
const s = await serve({ "/7": page("jods/persist", map), "/7live": page("jods/live", map), "/6": page("jods/persist", oldMap), "/o7": outer("/7"), "/o7live": outer("/7live"), "/o6": outer("/6") });
const b = await chromium.launch();
for (const p of ["7", "7live", "6"]) {
  const t = await b.newPage(), con = []; t.on("console", (m) => con.push(m.text().slice(0, 120))); t.on("pageerror", (e) => con.push("pageerror " + e.message.slice(0, 120)));
  await t.goto(`${s.url}/o${p}`); await t.waitForTimeout(500);
  console.log(p, await t.evaluate(() => said), con);
}
await b.close(); s.close();
