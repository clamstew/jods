// Two open tabs, each changes another key at the same moment (a clock tick, or a message from a server)
import { store } from "jods";
import { persist } from "jods/persist/local";
window.s = store({ a: 0, b: 0 });
persist(s, "two");
/*play
const two = await ctx.newPage(); await two.goto(url); await sleep(300);
const at = Date.now() + 600;
await Promise.all([page.evaluate((at) => { while (Date.now() < at - 200); setTimeout(() => { s.a = 1; }, at - Date.now()); }, at), two.evaluate((at) => { while (Date.now() < at - 200); setTimeout(() => { s.b = 1; }, at - Date.now() ); }, at)]);
await sleep(1500);
const j = () => JSON.stringify({ a: s.a, b: s.b });
say("tab 1", await page.evaluate(j), " tab 2", await two.evaluate(j), " stored", await two.evaluate(() => localStorage.two));
*/
