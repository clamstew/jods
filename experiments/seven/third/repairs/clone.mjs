import { createRequire } from "node:module"; const { chromium } = createRequire("/")("playwright"); const b = await chromium.launch(); const p = await b.newPage();
console.log(await p.evaluate(() => [["", ""], ["size=3", ""], ["multiple", ""], ["", "<optgroup disabled><option>z</option></optgroup>"], ["", "<option disabled>q</option>"]].map(([a, x]) => {
  const d = document.createElement("div"); d.innerHTML = `<select ${a}>${x}<option>a</option><option>b</option></select><select ${a}>${x}<option>a</option><option selected>b</option></select>`; document.body.append(d);
  return [...d.children].map((s) => { const start = s.value, c = s.cloneNode(true).value; s.selectedIndex = s.options.length - (start === "b" ? 2 : 1); return [start, c, s.value, s.cloneNode(true).value].join(); }).join(" ; ");
})));
await b.close();
