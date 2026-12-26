// The page closes right after a change
import { store } from "jods";
import { persist } from "jods/persist/local";
window.s = store({ n: 0 }); persist(s, "c");
/*play
await page.evaluate(() => { s.n = 1; location.reload(); }); await sleep(500); say("written, then reload in the same moment:", await page.evaluate(() => s.n));
await page.evaluate(() => { addEventListener("pagehide", () => { s.n = 2; }); }); await page.reload(); await sleep(200); say("written while the page closes:", await page.evaluate(() => s.n));
*/
