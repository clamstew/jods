import { store, html, mount } from "lib";
export const s = store({ name: "", age: 30, agree: false, color: "red", size: "S", note: "" });
mount(document.body, () => html`<form>
  <input name="name" bind=${[s, "name"]}>
  <input name="age" type="number" bind=${[s, "age"]}>
  <input name="agree" type="checkbox" bind=${[s, "agree"]}>
  <select name="color" bind=${[s, "color"]}><option>red</option><option>blue</option></select>
  <input name="size" type="radio" value="S" bind=${[s, "size"]}><input name="size" type="radio" value="M" bind=${[s, "size"]}>
  <textarea name="note" bind=${[s, "note"]}></textarea>
  <button ?disabled=${!s.name || !s.agree}>Send ${s.name}, ${s.age}, ${s.color}, ${s.size}</button>
</form>`);
