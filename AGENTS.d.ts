/**
 * jods on one page, for coding agents: signatures, examples, and what happens at runtime.
 * For the entries below you need no other file in this package, and no look into `dist/*.js`.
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
 * notes.list.push({ id: 1, text: "Hi", pinned: false }); // change it directly, no copies
 * notes.pinned; // 0, without () or .value. Only a computed() outside of a store is called: total()
 * const stop = notes.subscribe(() => console.log(notes.list.length)); // also runs once now
 * ```
 *
 * - The next line already sees a change. A row that you read from a store can go back into its list.
 *   For a selected row, keep its id: after a reload or an undo, one object in two places is two.
 * - `notes.subscribe(fn)`: fn gets no arguments. It runs now, and inside of each write that changes
 *   what it read. If it read nothing: of every write.
 * - `store<T extends object>(initial: T)`. Types come from the first value.
 *
 * COMPONENT
 * ```ts
 * import { ancestor, JodsElement } from "jods/element";
 * import { html } from "jods/html";
 *
 * class NoteCard extends JodsElement {
 *   static props = { note: null as Note | null };
 *   state = store({ open: false }); // state of this one element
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
 *   `id`: `removeNote()`, not `remove()`. Without parameters `remove()` is no type error, but jods calls
 *   it when it takes the element out of the page. jods uses `update`, `root`, `signal` itself.
 * - No shadow root, so the CSS of the page applies.
 * - `ancestor(el, ParentClass)` or `ancestor(el, "tag-name")` finds a parent across Shadow DOM.
 *   For a key-based W3C `context-request`, use `provide` / `consume` from `jods/context`.
 *
 * CONTEXT
 * ```ts
 * import { provide, consume } from "jods/context";
 * provide(host, "tabs", tabs, { signal: host.signal });
 * const tabs = consume(child, "tabs"); // undefined if nobody provides
 * ```
 *
 * HTML
 *
 * - `@event=${fn}`, `.property=${value}`, `?attribute=${on}`, `attribute=${text}`, and `key=${id}`
 *   on the first element of a row. The event needs no type. Text is escaped.
 * - An attribute is text, `style="width: ${n}px"` too, no object. `null` or `false` removes it.
 * - `null`, `undefined`, `false` show nothing. Lists: `${notes.list.map(n => html`<li key=${n.id}>...</li>`)}`.
 * - A render sets `.value` when the field shows something else. So write what is typed into a store
 *   with `@input`, as above, or a later render puts the old text back. The caret stays.
 *
 * SAVE
 * ```ts
 * import { persist } from "jods/persist/local"; // the same in jods/persist/session, without validate
 * persist(notes, "notes", { validate: data => Array.isArray(data.list) });
 * ```
 *
 * - `persist(store, key, options?): () => void`. Options: `validate`, `debounceMs` (100), `include`,
 *   `exclude` (top-level keys), `version`, `migrate(stored)`.
 * - Loads before it returns, then saves by itself, also when the page closes.
 * - Damaged JSON, or `validate` returns false or throws: the store keeps its first values, and the next
 *   save replaces what was stored. That is kept in `<key>.backup`.
 * - Storage full or blocked: nothing throws, the page goes on without saving.
 * - Open tabs take over each other's changes. No "storage" listener needed.
 *
 * UNDO
 * ```ts
 * import { history } from "jods/history";
 * import { batch } from "jods/batch";
 * const notesHistory = history(notes); // after persist()
 * batch(notes, () => { notes.list.length = 0; notes.list.push(first); }); // one step
 * ```
 *
 * - `undo()`, `redo()`, `canUndo`, `canRedo` (values, not functions; render() follows them), `clear()`.
 * - One step for each write to the store, or for each batch(). Text typed into one field is one step,
 *   until a pause of a second or another write. `flush()` ends that step now.
 * - `history(notes, { maxEntries })`: 50 by default, and the start counts too.
 * - A write after `undo()` drops what `redo()` had. `clear()` keeps the state.
 * - It covers the whole store. What should not be saved or undone goes into another store.
 */
export {};
