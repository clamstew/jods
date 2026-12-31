import { both, end } from "./br.mjs";
await both("hydrate: value= typed before the script", async ({ store, hydrate, JodsElement, tick }) => {
  const s = store({ name: "Ada", on: false, size: "s", n: 1, note: "x" });
  const f = document.querySelector("#n"), c = document.querySelector("#c"), sel = document.querySelector("select"), t = document.querySelector("textarea");
  f.focus(); f.value = "Ada Lovelace"; c.checked = true; sel.value = "l"; t.value = "x typed";
  f.setSelectionRange(3, 3);
  const { html } = hydrate;
  class S extends JodsElement {
    static hydrate = true; // for 6
    render() { return html`<form><input id="n" name="name" value=${s.name}><input id="c" type="checkbox" ?checked=${s.on}><select>${["s", "l"].map(x => html`<option ?selected=${x === s.size}>${x}</option>`)}</select><textarea value=${s.note}></textarea><b>${s.n}</b></form>`; }
  }
  S.define("s-form");
  await tick();
  return { same: f === document.querySelector("#n"), focus: document.activeElement === f, name: f.value, caret: f.selectionStart, checked: c.checked, select: sel.value, area: t.value };
}, { body: `<s-form><form><input id="n" name="name" value="Ada"><input id="c" type="checkbox"><select><option selected="">s</option><option>l</option></select><textarea>x</textarea><b>1</b></form></s-form>` });
end();
