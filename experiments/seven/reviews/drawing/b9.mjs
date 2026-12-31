import { open, end } from "./br.mjs";
for (const v of ["7", "6"]) {
  const b = await open(v);
  await b.run(async ({ store, html, JodsElement }) => {
    const s = window.s = store({ t: "", u: "", other: 0, rows: [{ id: 1, t: "" }, { id: 2, t: "" }, { id: 3, t: "" }] });
    window.ev = [];
    class T extends JodsElement { render() { return html`
      <input id="t" .value=${s.t} @input=${e => s.t = e.target.value} @compositionstart=${() => window.ev.push("start")} @compositionend=${e => window.ev.push("end:" + e.data)}>
      <input id="u" value=${s.u} @compositionend=${e => window.ev.push("end:" + e.data)}>
      <p>${s.other}</p><ul>${s.rows.map(r => html`<li key=${r.id}><input id=${"r" + r.id} .value=${r.t} @input=${e => r.t = e.target.value} @compositionend=${e => window.ev.push("end:" + e.data)}></li>`)}</ul>`; } }
    T.define("x-n"); document.body.append(document.createElement("x-n"));
  });
  const cdp = await b.p.context().newCDPSession(b.p);
  const compose = async (id, during) => {
    await b.p.click("#" + id);
    await b.p.evaluate(() => { window.ev = []; });
    for (const text of ["k", "か", "かn", "かんj", "かんじ"]) {
      await cdp.send("Input.imeSetComposition", { text, selectionStart: text.length, selectionEnd: text.length });
      await b.p.evaluate(during);
      await new Promise(r => setTimeout(r, 20));
    }
    await cdp.send("Input.insertText", { text: "漢字" });
    await new Promise(r => setTimeout(r, 20));
    return b.p.evaluate((id) => { const e = document.getElementById(id); return [e.value, window.ev.join(), document.activeElement?.id]; }, id);
  };
  console.log(v, "store follows:", await compose("t", () => {}), "| other data changes:", await compose("u", () => { window.s.other++; }), "| rows move:", await compose("r2", () => { window.s.rows.reverse(); }), "| rows are added in front:", await compose("r3", () => { window.s.rows.unshift({ id: Math.random(), t: "" }); }), "| focused row to the end:", await compose("r1", () => { const l = window.s.rows; l.push(l.splice(l.findIndex(x => x.id === 1), 1)[0]); l.unshift(l.pop()); }));
  console.log(JSON.stringify(await b.run(() => window.s.rows.map(r => r.t).join())), b.log.slice(0, 3));
  await b.close();
}
end();
