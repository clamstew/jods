// A new version of the app is out. One tab still has the old one open. (?v2 is the new version)
import { store } from "jods";
import { persist } from "jods/persist/local";
const v2 = location.search === "?v2";
window.s = v2 ? store({ items: [], tags: [] }) : store({ items: [] });
persist(s, "app", v2 ? { version: 2, migrate: (old) => ({ ...old, tags: old.tags ?? [] }) } : { version: 1 });
/*play
await page.evaluate(() => { s.items.push("from the old tab"); }); await sleep(250);
const two = await ctx.newPage(); await two.goto(url + "?v2"); await sleep(250);
await two.evaluate(() => { s.items.push("from the new tab"); s.tags.push("home"); }); await sleep(250);
await page.evaluate(() => { s.items.push("old tab again"); }); await sleep(300);
say("new tab shows", await two.evaluate(() => JSON.stringify(s)));
say("stored", await two.evaluate(() => localStorage.app), "backup", await two.evaluate(() => localStorage["app.backup"] ?? "none"));
*/
