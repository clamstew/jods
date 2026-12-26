// A basket where one product is there twice (small and large): both rows have the id of the product
import { store } from "jods";
import { persist } from "jods/persist/local";
window.s = store({ lines: [] }); persist(s, "basket");
/*play
const two = await ctx.newPage(); await two.goto(url); await sleep(200);
await page.evaluate(() => { s.lines = [{ id: 7, size: "S", n: 1 }]; }); await sleep(250);
await page.evaluate(() => { s.lines.push({ id: 7, size: "L", n: 5 }); }); await sleep(250);
await two.evaluate(() => { s.seen = true; }); await sleep(250);
say("tab 1 after tab 2 did something:", await page.evaluate(() => JSON.stringify(s.lines)));
*/
