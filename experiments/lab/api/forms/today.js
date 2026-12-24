import { store, html, mount } from "lib";
export const s = store({ name: "", age: 30, agree: false, color: "red", size: "S", note: "" });
mount(document.body, () => html`<form>
  <input name="name" .value=${s.name} @input=${(e) => { s.name = e.target.value; }}>
  <input name="age" type="number" .value=${s.age} @input=${(e) => { s.age = e.target.valueAsNumber; }}>
  <input name="agree" type="checkbox" .checked=${s.agree} @change=${(e) => { s.agree = e.target.checked; }}>
  <select name="color" .value=${s.color} @input=${(e) => { s.color = e.target.value; }}><option>red</option><option>blue</option></select>
  <input name="size" type="radio" value="S" .checked=${s.size === "S"} @change=${() => { s.size = "S"; }}><input name="size" type="radio" value="M" .checked=${s.size === "M"} @change=${() => { s.size = "M"; }}>
  <textarea name="note" .value=${s.note} @input=${(e) => { s.note = e.target.value; }}></textarea>
  <button ?disabled=${!s.name || !s.agree}>Send ${s.name}, ${s.age}, ${s.color}, ${s.size}</button>
</form>`);
