# jods on one page

For coding agents: a whole app, short forms, what happens at runtime. No need to read `dist`.

```ts
import { computed, store } from "jods";
import { JodsElement } from "jods/element";
import { history } from "jods/history";
import { html, render } from "jods/html";
import { persist } from "jods/persist/local";

type Note = { id: number; text: string; done: boolean };
const notes = store({
  list: [] as Note[], // an empty list needs its type
  open: computed((): number => notes.list.filter(n => !n.done).length),
});
persist(notes, "notes", { validate: data => Array.isArray(data.list) });
const steps = history(notes); // after persist()
const form = store({ text: "" }); // its own store: not saved, no undo steps

function add() {
  notes.list.push({ id: Date.now(), text: form.text, done: false }); // change it directly, no copies
  form.text = "";
}
// A part without its own state is a function
const row = (note: Note) => html`<li key=${note.id}>
  <input type="checkbox" .checked=${note.done} @change=${() => note.done = !note.done} /> ${note.text}
  <button @click=${() => notes.list = notes.list.filter(n => n.id !== note.id)}>Remove</button>
</li>`;

class NotesApp extends JodsElement {
  render() {
    return html`
      <form @submit=${add}>
        <input .value=${form.text} @input=${e => form.text = e.target.value} />
        <button ?disabled=${!form.text}>Add</button>
      </form>
      <ul>${notes.list.map(row)}</ul>
      ${notes.open > 0 && html`<p>${notes.open} open</p>`}
      <button ?disabled=${!steps.canUndo} @click=${steps.undo}>Undo</button>
    `;
  }
}
NotesApp.define("notes-app"); // <notes-app></notes-app>
```

More:

```ts
// Props, and a form with Save. FormData: all is text, a checkbox that is off is missing
class NoteForm extends JodsElement {
  static props = { note: null as Note | null };
  render({ note }: typeof NoteForm.props) {
    return html`<form @submit=${e => Object.assign(note!, Object.fromEntries(new FormData(e.target)))}>
      <input name="text" value=${note!.text} /> <button>Save</button>
    </form>`;
  }
}
NoteForm.define("note-form"); // <note-form key=${note.id} .note=${note}></note-form>
// Pages, without an element. "?? home": unknown address
const nav = store({ page: location.hash });
addEventListener("hashchange", () => nav.page = location.hash);
const home = () => html`<notes-app></notes-app>`;
const pages: Record<string, typeof home> = { "#help": () => html`<h1>Help</h1>` };
nav.subscribe(() => render(document.querySelector("#app")!, (pages[nav.page] ?? home)()));
```

- **Store:** the next line sees a change. `notes.open` is a value, but a `computed()` outside of a store is called: `total().rows`. `total.rows` is undefined.
- `const stop = notes.subscribe(...)` runs now, then after each write to a key it read, before your next line. Not for the same value. `batch(notes, () => { ... })` from `jods/batch` makes several writes one.
- Selected row: keep its id. One object in two places gets out of step.
- **Element:** render() runs again when a key it read changed: once, after your handler. Read keys, not `json(notes)`. Then `onrender()`, for `focus()`. Focus, caret and typed text stay, also when rows with a `key` move.
- `onconnect()`, `ondisconnect()`. Listeners with `{ signal: this.signal }` end by themselves.
- Do not call a method `remove`, `focus`, `click`, `title`, `hidden`, `id`, `update`, `root` or `signal`. jods calls `remove()` itself.
- The page's CSS applies. With `static shadow = true` it stays out: repeat `* { box-sizing: border-box }` in `static styles`.
- **html:** `null`, `false` and `""` show nothing, `0` shows: `n > 0 && ...`. Text is escaped.
- Each render sets `.value` again, so keep what is typed in a store.
- `@submit` does not reload the page. Other buttons there: `type="button"`.
- **persist:** loads before it returns, saves by itself, follows other tabs. Damaged data goes to `notes.backup`, the first values stay. A failed save calls `onError`, nothing is thrown.
- **history:** `undo()`, `redo()`, `canUndo`, `canRedo`. A step is one write, one `batch()`, or typing in one field until a pause of a second.
- React, Preact, sync and more: one type file each, as `dist/react.d.ts`. Questions: https://jods.run/faq.md
