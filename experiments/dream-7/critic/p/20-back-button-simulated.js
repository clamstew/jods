// Back button: the browser shows the old page again as it was, and "storage" events did not reach it. SIMULATED: this
// browser has no back/forward cache under Playwright, so the test swallows the event and sends "pageshow" itself.
import { store } from "jods";
let asleep = false;
addEventListener("storage", (e) => { if (asleep) e.stopImmediatePropagation(); }, true);
const { persist } = await import("jods/persist/local");
window.s = store({ items: ["start"], note: "" });
persist(s, "b");
window.sleepNow = () => (asleep = true);
window.wakeUp = () => { asleep = false; dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })); };
/*play
await page.evaluate(() => sleepNow());
const two = await ctx.newPage(); await two.goto(url); await sleep(200);
await two.evaluate(() => { s.items.push("written on page 2"); }); await sleep(250);
await page.evaluate(() => wakeUp()); await sleep(100);
say("page 1 shows", await page.evaluate(() => JSON.stringify(s.items)));
await page.evaluate(() => { s.note = "hi"; }); await sleep(250);
say("stored:", await page.evaluate(() => localStorage.b));
*/
