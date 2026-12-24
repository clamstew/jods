// Idea (c) for #447: `<form ${edit(todo)}>` fills the named fields and writes them back on submit.
const forms = new WeakMap();
const get = (f) =>
  f.type === "checkbox"
    ? f.checked
    : f.type === "number" || f.type === "range"
      ? f.value === ""
        ? null
        : f.valueAsNumber
      : f.value;
const fields = (form, item) =>
  [...form.elements].filter((f) => f.name && f.name in item);
const show = (f, v) => {
  if (f.type === "checkbox") f.checked = !!v;
  else if (f.type === "radio") f.checked = f.value === String(v);
  else if (f.value !== String(v ?? "")) f.value = v ?? "";
};
/** `save(values)` replaces the write. Return false to refuse: the text stays. */
export const edit =
  (item, save = (values) => void Object.assign(item, values)) =>
  (form) => {
    let s = forms.get(form);
    if (!s) {
      forms.set(form, (s = { typed: new Set() }));
      form.addEventListener("input", (e) => s.typed.add(e.target.name));
      form.addEventListener("reset", () => {
        s.typed.clear();
        queueMicrotask(() =>
          fields(form, s.item).forEach((f) => show(f, s.item[f.name])),
        );
      });
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        const values = {};
        // Only what was typed, so a field nobody touched does not undo another tab's change.
        for (const f of fields(form, s.item))
          if (s.typed.has(f.name) && (f.type !== "radio" || f.checked))
            values[f.name] = get(f);
        if (s.save(values) !== false) {
          s.typed.clear();
          fields(form, s.item).forEach((f) => show(f, s.item[f.name]));
        }
      });
    }
    // The id, not the object: an undo or another tab can replace or refill the object.
    if (s.id !== item.id) s.typed.clear();
    s.id = item.id;
    s.item = item;
    s.save = save;
    for (const f of fields(form, item)) {
      const v = item[f.name]; // also read when typed, so the render follows it
      if (!s.typed.has(f.name)) show(f, v);
    }
  };
