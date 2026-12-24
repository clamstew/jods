import { store, html, mount } from "lib";
export const s = store({ name: "", age: 30, agree: false, color: "red", size: "S", note: "" });
const typed = ({ target: t }) => { s[t.name] = t.type === "checkbox" ? t.checked : t.type === "number" ? t.valueAsNumber : t.value; };
mount(document.body, () => html`<form @input=${typed}>
  <input name="name" .value=${s.name}>
  <input name="age" type="number" .value=${s.age}>
  <input name="agree" type="checkbox" .checked=${s.agree}>
  <select name="color" .value=${s.color}><option>red</option><option>blue</option></select>
  <input name="size" type="radio" value="S" .checked=${s.size === "S"}><input name="size" type="radio" value="M" .checked=${s.size === "M"}>
  <textarea name="note" .value=${s.note}></textarea>
  <button ?disabled=${!s.name || !s.agree}>Send ${s.name}, ${s.age}, ${s.color}, ${s.size}</button>
</form>`);
