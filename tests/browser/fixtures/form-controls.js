// Form fields, <details>, <dialog>, a popover, a table, slots and a form element of our own, in one page. For form-controls.spec.ts
import { store } from "jods";
import { define, JodsElement } from "jods/element";
import { html } from "jods/html";
const wrong = [], ok = (name, is, want) => JSON.stringify(is) === JSON.stringify(want) || wrong.push(`${name}: ${JSON.stringify(is)}, not ${JSON.stringify(want)}`);
const tick = () => new Promise((d) => setTimeout(d, 30));
const app = store({ size: "m", tags: ["a", "c"], more: false, rows: [{ id: 1, n: "x" }, { id: 2, n: "y" }], cols: ["id", "n"], day: "2026-12-31", n: 3, agree: null, note: "a\nb", level: 40 });
define("x-form", () => html`<form>
  ${["s", "m", "l"].map((v) => html`<label><input type="radio" name="size" value=${v} .checked=${app.size === v} @change=${() => (app.size = v)}>${v}</label>`)}
  <select multiple name="tags" @change=${(e) => (app.tags = [...e.target.selectedOptions].map((o) => o.value))}>${["a", "b", "c"].map((t) => html`<option value=${t} .selected=${app.tags.includes(t)}>${t}</option>`)}</select>
  <details .open=${app.more} @toggle=${(e) => (app.more = e.target.open)}><summary>More</summary><p>${app.more ? "is open" : "is closed"}</p></details>
  <table><caption>${app.rows.length} rows</caption><thead><tr>${app.cols.map((c) => html`<th>${c}</th>`)}</tr></thead><tbody>${app.rows.map((r) => html`<tr key=${r.id}>${app.cols.map((c) => html`<td>${r[c]}</td>`)}</tr>`)}</tbody></table>
  <input type="date" name="day" value=${app.day} @input=${(e) => (app.day = e.target.value)}>
  <input type="number" name="n" .value=${app.n} @input=${(e) => (app.n = +e.target.value)}>
  <input type="range" min="0" max="100" .value=${app.level} @input=${(e) => (app.level = +e.target.value)}>
  <progress max="100" value=${app.level}></progress><meter max="100" value=${app.level}></meter>
  <textarea name="note" .value=${app.note} @input=${(e) => (app.note = e.target.value)}></textarea>
  <input type="checkbox" name="agree" .indeterminate=${app.agree === null} .checked=${!!app.agree} @change=${(e) => (app.agree = e.target.checked)}>
  <button type="button" popovertarget="pop">?</button><div id="pop" popover>${app.n} help</div>
</form>`);
define("x-dialog", () => html`<dialog><form method="dialog"><p>${app.n}</p><button value="yes">Yes</button></form></dialog>`);
class Box extends JodsElement { static shadow = true; render() { return html`<h2><slot name="title">No title</slot></h2><slot></slot><i>${app.n}</i>`; } }
customElements.define("x-box", Box);
class Rating extends JodsElement { static formAssociated = true; constructor() { super(); this.inner = this.attachInternals(); this.my = store({ stars: 0 }); } render() { this.inner.setFormValue(String(this.my.stars)); return html`${[1, 2, 3].map((n) => html`<button type="button" aria-pressed=${String(n <= this.my.stars)} @click=${() => (this.my.stars = n)}>${n}</button>`)}`; } formResetCallback() { this.my.stars = 0; } }
customElements.define("x-rating", Rating);
/** Uses all of it as a person does, and from the store. Gives what is wrong. */
const city = store({ country: "ch", city: "Bern", size: "XXL", n: 0 }), cities = { ch: ["Bern", "Basel"], it: ["Milan", "Rome"], none: [] };
define("x-place", () => html`<form><select name="city" value=${city.city}>${cities[city.country].map((x) => html`<option key=${x}>${x}</option>`)}</select><select name="size" value=${city.size}><option>s</option><option>m</option></select>${city.n}</form>`);
export const run = async () => {
  document.body.innerHTML = `<x-form></x-form><x-dialog></x-dialog><x-box><b slot="title">T</b><p>inside</p></x-box><form id="f"><x-rating name="stars"></x-rating></form>`; await tick();
  const $ = (q) => document.querySelector(q), $$ = (q) => [...document.querySelectorAll(q)], radios = () => $$("[name=size]").map((r) => r.checked), form = $("x-form form");
  ok("radio: first", radios(), [false, true, false]); $$("[name=size]")[2].click(); await tick();
  ok("radio: click", [radios(), app.size], [[false, false, true], "l"]);
  app.size = "s"; await tick();
  ok("radio: from the store", radios(), [true, false, false]); app.size = "l"; await tick(); app.size = "m"; await tick();
  ok("radio: twice from the store", radios(), [false, true, false]);
  ok("select multiple: first", [...$("select").selectedOptions].map((o) => o.value), ["a", "c"]); $("select").options[1].selected = true; $("select").dispatchEvent(new Event("change")); await tick();
  ok("select multiple: choose", app.tags, ["a", "b", "c"]);
  app.tags = ["b"]; await tick();
  ok("select multiple: from the store", [...$("select").selectedOptions].map((o) => o.value), ["b"]); app.tags.push("c"); await tick();
  ok("select multiple: push", [...$("select").selectedOptions].map((o) => o.value), ["b", "c"]);
  // The options of one <select> hang on another one. The browser chooses by itself when the chosen option goes away
  const place = document.body.appendChild(document.createElement("x-place")), sends = (name) => new FormData(place.querySelector("form")).get(name);
  ok("select: first", [sends("city"), place.querySelectorAll("select")[1].value], ["Bern", ""]); city.country = "it"; city.city = "Rome"; await tick();
  ok("select: other options and another value at once", sends("city"), "Rome"); city.country = "none"; await tick(); city.country = "it"; await tick();
  ok("select: the options were gone", sends("city"), "Rome"); place.querySelectorAll("select")[1].value = "m"; city.n++; await tick();
  ok("select: what somebody chose stays", sends("size"), "m"); place.remove();
  $("summary").click(); await tick(); await tick();
  ok("details: click", [app.more, $("details").open, $("details p").textContent], [true, true, "is open"]); app.more = false; await tick(); await tick();
  ok("details: from the store", [$("details").open, app.more], [false, false]); $("summary").click(); await tick(); await tick();
  ok("details: again", [app.more, $("details").open], [true, true]);
  const td = () => $$("tbody tr").map((r) => [...r.cells].map((c) => c.textContent).join());
  ok("table: first", td(), ["1,x", "2,y"]); app.rows.push({ id: 3, n: "z" }); app.cols.reverse(); await tick();
  ok("table: row and columns", [td(), $("caption").textContent, $$("th").map((t) => t.textContent)], [["x,1", "y,2", "z,3"], "3 rows", ["n", "id"]]);
  ok("table: no extra tbody", $$("tbody").length, 1);
  app.rows.sort((a, b) => b.id - a.id); await tick();
  ok("table: sort", td(), ["z,3", "y,2", "x,1"]);
  ok("date", $("[name=day]").value, "2026-12-31"); app.day = "2027-01-01"; await tick();
  ok("date: from the store", $("[name=day]").value, "2027-01-01"); app.day = ""; await tick();
  ok("date: empty", $("[name=day]").value, "");
  const n = $("[name=n]"); n.value = ""; n.dispatchEvent(new Event("input")); await tick();
  ok("number: emptied", app.n, 0); app.n = 12; await tick();
  ok("number: from the store", n.value, "12");
  const range = $("[type=range]"); range.value = 70; range.dispatchEvent(new Event("input")); await tick();
  ok("range moves progress and meter", [$("progress").value, $("meter").value, range.value], [70, 70, "70"]); app.level = 10; await tick();
  ok("range: from the store", [range.value, $("progress").value], ["10", 10]);
  ok("textarea: first", $("textarea").value, "a\nb"); $("textarea").value = "typed"; $("textarea").dispatchEvent(new Event("input")); await tick(); app.note = ""; await tick();
  ok("textarea: emptied after typing", $("textarea").value, "");
  const c = $("[name=agree]");
  ok("checkbox: undecided", [c.indeterminate, c.checked], [true, false]); c.click(); await tick();
  ok("checkbox: click", [app.agree, c.checked, c.indeterminate], [true, true, false]); app.agree = null; await tick();
  ok("checkbox: undecided again", [c.indeterminate, c.checked], [true, false]);
  if ($("#pop").showPopover) { $("#pop").showPopover(); app.n = 13; await tick();
  ok("popover stays open while its text changes", [$("#pop").matches(":popover-open"), $("#pop").textContent], [true, "13 help"]); }
  const d = $("dialog"); d.showModal(); app.n = 14; await tick();
  ok("dialog stays open while it changes", [d.open, d.matches(":modal"), $("dialog p").textContent], [true, true, "14"]); $("dialog button").click(); await tick();
  ok("dialog: closed", [d.open, d.returnValue], [false, "yes"]); app.n = 15; await tick();
  ok("dialog: stays closed", d.open, false);
  const box = $("x-box").shadowRoot, slots = [...box.querySelectorAll("slot")];
  ok("slots", slots.map((s) => s.assignedNodes().map((x) => x.textContent).join()), ["T", "inside"]); app.n = 16; await tick();
  ok("slots after a change", [slots[0].isConnected, slots[1].assignedNodes()[0].textContent, box.querySelector("i").textContent], [true, "inside", "16"]);
  $$("x-rating button")[1].click(); await tick();
  ok("own form element", [new FormData($("#f")).get("stars"), $$("x-rating button").map((b) => b.getAttribute("aria-pressed"))], ["2", ["true", "true", "false"]]); $("#f").reset(); await tick();
  ok("own form element: reset", new FormData($("#f")).get("stars"), "0");
  ok("what the form would send", [...new FormData(form)].map((e) => e.join("=")), ["size=m", "tags=b", "tags=c", "day=", "n=16", "note="]);
  // The form is reset by the browser: what the store has is not what is on the page any more. The next change of the key shows again
  app.size = "l"; app.day = "2026-01-02"; await tick(); form.reset(); await tick(); app.size = "s"; app.day = "2026-01-03"; await tick();
  ok("after form.reset() the store still wins", [radios(), $("[name=day]").value], [[true, false, false], "2026-01-03"]);
  return wrong;
};
