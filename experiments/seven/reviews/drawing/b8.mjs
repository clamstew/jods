import { open, end } from "./br.mjs";
for (const v of ["7", "6"]) {
  const b = await open(v);
  await b.run(async ({ store, html, JodsElement }) => {
    const s = window.s = store({ n: "", m: "", t: "", c: "", d: "" });
    class T extends JodsElement { render() { return html`
      <input id="a" type="number" step="any" .value=${s.n} @input=${e => s.n = +e.target.value}>
      <input id="b" type="number" step="any" .value=${s.m} @input=${e => s.m = e.target.value}>
      <input id="v" type="number" step="any" .value=${s.v} @input=${e => s.v = e.target.valueAsNumber}>
      <div id="c" contenteditable @input=${e => s.c = e.target.textContent}>${s.c}</div>
      <div id="d" contenteditable .textContent=${s.d} @input=${e => s.d = e.target.textContent}></div>
      <input id="t" .value=${s.t} @input=${e => s.t = e.target.value.toUpperCase()}>
      <p>${s.n}|${s.m}</p>`; } }
    T.define("x-n"); document.body.append(document.createElement("x-n"));
  });
  const type = async (id, text) => {
    await b.p.click("#" + id);
    await b.p.keyboard.type(text, { delay: 15 });
    return b.p.evaluate((id) => { const e = document.getElementById(id); return e.value ?? e.textContent; }, id);
  };
  console.log(v, "number + :", await type("a", "1.5"), "| number text:", await type("b", "1.5"), "| valueAsNumber:", await type("v", "-5.25"), "| contenteditable ${}:", await type("c", "hello"), "| .textContent:", await type("d", "hello"), "| upper:", await type("t", "abc"), JSON.stringify(await b.run(() => ({ ...window.s }))), b.log.slice(0, 3));
  // typed in the middle, upper case
  await b.p.evaluate(() => { const t = document.getElementById("t"); t.focus(); t.setSelectionRange(1, 1); });
  await b.p.keyboard.type("xyz", { delay: 15 });
  console.log("   middle:", await b.p.evaluate(() => { const t = document.getElementById("t"); return [t.value, t.selectionStart]; }));
  await b.close();
}
end();
