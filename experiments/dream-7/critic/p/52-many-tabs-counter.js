// A clock in the store that each open tab writes (docs: "Do not let each tab insist on its own value"). Do they answer each other forever?
import { onUpdate, store } from "jods";
import { persist } from "jods/persist/local";
window.s = store({ text: "", updatedAt: 0 }); persist(s, "u"); let n = 0;
onUpdate(s, () => { void s.text; if (window.go) { s.updatedAt = performance.now() + Math.random(); n++; } }); window.count = () => n;
/*play
const two = await ctx.newPage(); await two.goto(url); await sleep(200);
for (const p of [page, two]) await p.evaluate(() => { window.go = 1; });
await page.evaluate(() => { s.text = "hello"; }); await sleep(1500);
say("runs in 1.5 s: tab 1", await page.evaluate(() => count()), "tab 2", await two.evaluate(() => count()));
*/
