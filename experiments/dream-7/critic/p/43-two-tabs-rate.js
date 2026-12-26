// How often do two tabs lose a change, when the second one writes 0 to 40 ms after the first? 12 rounds for each gap
import { store } from "jods";
import { persist } from "jods/persist/local";
window.s = store({ a: 0, b: 0 }); persist(s, "rate");
/*play
const two = await ctx.newPage(); await two.goto(url); await sleep(200);
const set = (p, k, v, at) => p.evaluate(([k, v, at]) => new Promise((done) => setTimeout(() => { while (Date.now() < at); s[k] = v; done(); }, at - Date.now() - 4)), [k, v, at]);
const out = []; let v = 0;
for (const gap of [0, 2, 5, 10, 40]) { let lost = 0;
  for (let i = 0; i < 12; i++) { v++; const at = Date.now() + 25; await Promise.all([set(page, "a", v, at), set(two, "b", v, at + gap)]); await sleep(gap ? 130 : 130);
    const r = [await page.evaluate(() => [s.a, s.b]), await two.evaluate(() => [s.a, s.b])].flat(); if (r.some((x) => x !== v)) lost++;
    await page.evaluate((v) => { s.a = v; s.b = v; }, v); await sleep(120); await two.evaluate((v) => { s.a = v; s.b = v; }, v); await sleep(20); }
  out.push(gap + " ms: " + lost + " of 12"); }
say("a change was lost:", out.join(", "));
*/
