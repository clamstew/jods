import { store, html, mount, ref } from "lib";
export const s = store({ name: "", age: 30, agree: false, color: "red", size: "S", note: "" });
mount(document.body, () => html`<form>
  <input name="name" .value=${ref(s).name}>
  <input name="age" type="number" .value=${ref(s).age}>
  <input name="agree" type="checkbox" .checked=${ref(s).agree}>
  <select name="color" .value=${ref(s).color}><option>red</option><option>blue</option></select>
  <input name="size" type="radio" value="S" .checked=${ref(s).size}><input name="size" type="radio" value="M" .checked=${ref(s).size}>
  <textarea name="note" .value=${ref(s).note}></textarea>
  <button ?disabled=${!s.name || !s.agree}>Send ${s.name}, ${s.age}, ${s.color}, ${s.size}</button>
</form>`);
