/**
 * jods on one page, for coding agents: signatures, examples, and runtime behavior.
 * A whole small app is in USAGE.md.
 *
 * STATE
 * ```ts
 * import { computed, store } from "jods";
 *
 * const notes = store({
 *   list: [] as Note[],
 *   pinned: computed((): number => notes.list.filter(n => n.pinned).length),
 * });
 * notes.list.push({ id: 1, text: "Hi", pinned: false }); // change directly
 * notes.pinned; // 0, without () or .value. Only computed() outside a store is called: total()
 * const stop = notes.subscribe(() => console.log(notes.list.length)); // also runs once now
 * ```
 *
 * - The next line already sees a change. A row read from a store can go back into its list.
 *   Keep the id of a selected row: after a reload or undo, one object in two places becomes two.
 * - `notes.subscribe(fn)`: fn gets no arguments. It runs now, and inside each write that changes
 *   what it read (every write if it read nothing).
 * - `store<T extends object>(initial: T)`. Types come from the first value.
 *
 * COMPONENT
 * ```ts
 * import { JodsElement } from "jods/element";
 * import { html } from "jods/html";
 *
 * class NoteCard extends JodsElement {
 *   static props = { note: null as Note | null };
 *   state = store({ open: false }); // this element's state
 *   onconnect() {} // in the page. Listeners with { signal: this.signal } end by themselves
 *   ondisconnect() {}
 *   onrender() {} // after each render, with the new elements in the page: this.querySelector()
 *   render({ note }: typeof NoteCard.props) {
 *     return html`<input .value=${note!.text} @input=${e => note!.text = e.target.value} />`;
 *   }
 * }
 * NoteCard.define("note-card"); // html`<note-card key=${note.id} .note=${note}></note-card>`
 * ```
 *
 * - render() runs again when a store value it read changes: once, right after your handler, not
 *   inside it. Look for new elements in onrender(). `this.update()` renders without a change.
 * - The class is an HTMLElement. Do not call a method `remove`, `focus`, `click`, `title`, `hidden` or
 *   `id`: `removeNote()`, not `remove()`. `remove()` without parameters is no type error, but jods
 *   calls it on removal from the page. jods uses `update`, `root`, `signal` itself.
 * - No shadow root, so the CSS of the page applies.
 * - `jods/element`: `ancestor(el, ParentClass)` walks slots/parents/hosts; throw if missing.
 *
 * HTML
 * - `@event=${fn}`, `.property=${value}`, `?attribute=${on}`, `attribute=${text}`, and `key=${id}`
 *   on the first element of a row. The event needs no type. Text is escaped.
 * - An attribute is text, `style="width: ${n}px"` too, no object. `null` or `false` removes it.
 * - `null`, `undefined`, `false` show nothing. Lists: `${notes.list.map(n => html`<li key=${n.id}>...</li>`)}`.
 * - A render sets `.value` when the field differs. Write typed text into a store with `@input`, as
 *   above, or a later render restores the old text. The caret stays.
 *
 * SAVE
 * ```ts
 * import { persist } from "jods/persist/local"; // the same in jods/persist/session, without validate
 * persist(notes, "notes", { validate: data => Array.isArray(data.list) });
 * ```
 *
 * - `persist(store, key, options?): () => void`. Options: `validate`, `debounceMs` (100),
 *   `include`/`exclude` (top-level keys), `version`, `migrate(stored)`.
 * - Loads before returning, then saves automatically, also when the page closes.
 * - Damaged JSON, or `validate` returns false or throws: the store keeps its first values. The next
 *   save replaces stored data, kept in `<key>.backup`.
 * - Storage full or blocked: no error, the page goes on without saving.
 * - Open tabs share each other's changes. No "storage" listener needed.
 *
 * UNDO
 * ```ts
 * import { history } from "jods/history";
 * import { batch } from "jods/batch";
 * const notesHistory = history(notes); // after persist()
 * batch(notes, () => { notes.list.length = 0; notes.list.push(first); }); // one step
 * ```
 *
 * - `undo()`, `redo()`, `canUndo`, `canRedo`, `currentIndex`, `length` (reactive), `clear()`.
 * - One turn is one step (microtask). Typed text: one step until a 1 s pause or other write.
 *   Paste or delete starts a new step. `flush()` ends it now. No `entries` / `getEntries()` /
 *   `getCurrentIndex()`. Counter: `${h.currentIndex} / ${h.length}`; latest: `travelTo(h.length)`.
 * - `history(notes, { maxEntries })`: 50 by default. Replace a `Date` to record a step; in-place
 *   mutation is unseen. Added methods and computed stay; a replaced computed comes back on undo.
 * - A write after `undo()` drops redo. `clear()` keeps state. Covers the store.
 */
export {};
