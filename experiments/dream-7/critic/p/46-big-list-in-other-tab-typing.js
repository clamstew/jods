// Tab 1 types in a note while tab 2 (another window) checks things off. A change every 60 ms in each tab, for 3 seconds
import { store } from "jods";
import { persist } from "jods/persist/local";
window.s = store({ note: "", done: {}, rows: Array.from({ length: +(new URLSearchParams(location.search).get("rows") || 0) }, (_, id) => ({ id, text: "row number " + id })) }); persist(s, "both");
window.type = (ms) => new Promise((ok) => { let n = 0; const t = setInterval(() => { s.note += String.fromCharCode(97 + (n++ % 26)); if (n * 60 > ms) { clearInterval(t); ok(n); } }, 60); });
window.check = (ms) => new Promise((ok) => { let n = 0; const t = setInterval(() => { s.done["k" + n++] = true; if (n * 60 > ms) { clearInterval(t); ok(n); } }, 61); });
/*play
for (const rows of [0, 5000]) { await page.evaluate(() => localStorage.clear()); await page.goto(url + "?rows=" + rows); await sleep(200);
const two = await ctx.newPage(); await two.goto(url + "?rows=" + rows); await sleep(400);
const [a, b] = await Promise.all([page.evaluate(() => type(3000)), two.evaluate(() => check(3000))]); await sleep(600);
const [t1, d1] = await page.evaluate(() => [s.note.length, Object.keys(s.done).length]), [t2, d2] = await two.evaluate(() => [s.note.length, Object.keys(s.done).length]);
say(rows + " rows. Typed " + a + " letters and checked " + b + ". Tab 1 has " + t1 + " and " + d1 + ", tab 2 has " + t2 + " and " + d2); await two.close(); }
*/
