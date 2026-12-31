import { both, end } from "./br.mjs";
await both("value= follows the store (nobody typed)", async ({ store, html, JodsElement, tick }) => {
  const cases = {
    color: ["color", "#FF0000", "#00FF00"],
    text_newline: ["text", "one\ntwo", "three"],
    email_space: ["email", " a@b.de ", "c@d.de"],
    url_space: ["url", "https://a.de ", "https://b.de"],
    range: ["range", 150, 20],
    number_nan: ["number", NaN, 5],
    number_ok: ["number", 4, 5],
    date_iso: ["date", "2026-12-30T00:00:00.000Z", "2026-12-31"],
    datetime_seconds: ["datetime-local", "2026-12-30T10:00:00", "2026-12-31T11:00"],
    time: ["time", "09:00:00", "10:30"],
    text: ["text", "a", "b"],
  };
  const s = store(Object.fromEntries(Object.entries(cases).map(([k, v]) => [k, v[1]])));
  s.area = "one\r\ntwo"; s.area2 = "one";
  const el = {};
  class F extends JodsElement { render() { return html`${Object.entries(cases).map(([k, [type]]) => html`<input id=${k} type=${type} value=${s[k]}>`)}<textarea id="area" value=${s.area}></textarea><textarea id="area2" value=${s.area2}></textarea>`; } }
  F.define("x-f"); document.body.append(document.createElement("x-f"));
  const read = () => Object.fromEntries([...document.querySelectorAll("[id]")].map(e => [e.id, e.value]));
  const one = read();
  for (const [k, v] of Object.entries(cases)) s[k] = v[2];
  s.area = "three\r\nfour"; s.area2 = "three";
  await tick();
  const two = read();
  return Object.fromEntries(Object.keys(one).map(k => [k, `${JSON.stringify(one[k])} -> ${JSON.stringify(two[k])}, attribute ${JSON.stringify(document.getElementById(k).getAttribute("value"))}`]));
});
end();
