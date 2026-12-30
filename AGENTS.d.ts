/**
 * jods on one page, for coding agents: signatures, examples, and runtime behavior.
 * A whole small app, with its server, is in USAGE.md.
 *
 * STATE
 * ```ts
 * import { computed, onUpdate, store } from "jods";
 *
 * const notes = store({
 *   list: [] as Note[],
 *   pinned: computed((): number => notes.list.filter(n => n.pinned).length),
 * });
 * notes.list.push({ id: crypto.randomUUID(), text: "Hi", pinned: false }); // change directly
 * notes.pinned; // 0, without () or .value. Only computed() outside a store is called: total()
 * const stop = onUpdate(notes, () => console.log(notes.list.length)); // also runs once now
 * ```
 *
 * - The next line already sees a change. A row read from a store can go back into its list.
 *   Keep the id of a selected row: saved or shared, one object in two places becomes two.
 * - `onUpdate(store, fn)`: fn gets no arguments. It runs now, and once after the code that changed
 *   what it read (any change if it read nothing), not inside the write. In a test, `flush()` from
 *   `jods` runs all that wait.
 * - `store<T extends object>(initial: T)`. Types come from the first value. `json(notes)`: plain copy.
 *
 * COMPONENT
 * ```ts
 * import { define, JodsElement } from "jods/element";
 * import { html } from "jods/html";
 *
 * class NoteCard extends JodsElement {
 *   static props = { note: null as Note | null };
 *   state = store({ open: false }); // plain fields are not reactive
 *   onconnect() {} // in the page. Listeners with { signal: this.signal } end by themselves
 *   ondisconnect() {}
 *   onrender() {} // after each render, with the new elements in the page: this.querySelector()
 *   render({ note }: typeof NoteCard.props) {
 *     return html`<input .value=${note!.text} @input=${e => note!.text = e.target.value} />`;
 *   }
 * }
 * NoteCard.define("note-card"); // html`<note-card key=${note.id} .note=${note}></note-card>`
 * // Without a class, if it only shows something. With props: first values, then function
 * define("note-count", () => html`<b>${notes.list.length}</b>`);
 * define("note-tag", { text: "" }, ({ text }) => html`<i>${text}</i>`);
 * ```
 *
 * - render() runs again when a store value it read changes: once, right after your handler, not
 *   inside it. `this.update()` renders without a change.
 * - The class is an HTMLElement. Do not call a method `remove`, `focus`, `click`, `title`, `hidden` or
 *   `id`: `removeNote()`, not `remove()`. jods itself uses `remove`, `update`, `root`, `signal`.
 * - No shadow. Page CSS. Bookkeeping: `_x`/`#x`.
 * - `jods/element`: `ancestor()` throws by default; `{ optional: true }` for null.
 *
 * HTML
 * - `@event=${fn}`, `.property=${value}`, `?attribute=${on}`, `attribute=${text}`, and `key=${id}`
 *   on the first element of a row. The event needs no type. Text is escaped.
 * - An attribute is text, `style="width: ${n}px"` too, no object. `null` or `false` removes it.
 * - `null`, `undefined`, `false` show nothing. Lists: `${notes.list.map(n => html`<li key=${n.id}>...</li>`)}`.
 * - A render sets `.value` when the field differs. Write typed text into a store with `@input`, as
 *   above, or a later render restores the old text. The caret stays.
 *
 * SAVE AND SHARE
 * ```ts
 * import { persist, sync } from "jods/live";
 * persist(notes, "notes"); // on this device: after a reload, in other tabs, offline
 * const server = sync(notes, "/live"); // everybody else
 * ```
 *
 * - `persist(store, key)`: what was saved is there on the next line. It saves the whole store, so
 *   what should not be saved goes in another one. Only this tab: `persist(draft, "draft", sessionStorage)`.
 * - `sync(store, to): Stop`. `to`: the address of a server, `() => new WebSocket(url)`, or a
 *   BroadcastChannel. `server.open`, `server.waiting` (changes not sent yet) are reactive. It
 *   connects again by itself. `server()` ends it.
 * - In Node, from `jods/live/server`: `persist(notes, "notes.jsonl")` keeps it in a file. Then for each
 *   page `serve(notes, socket, { canWrite: (path, value) => boolean })`. Who connects can read the
 *   whole store: one store for each room. The server changes it directly too.
 * - Each row needs an `id` that nobody else can make: `crypto.randomUUID()`, not `length + 1`.
 * - Different fields: both changes stay. The same field: the later one. A row that is changed here and
 *   deleted there is deleted. Texts in a list (tags, votes) count one by one.
 * - Not `total++` for many people: give each one a row, and count. Not one list for each column of a
 *   board: one list, and a field `column`.
 * - What only this page needs, such as a filter or the selected id: another `store()`.
 * - Storage full or blocked: the console says so once, the page goes on.
 *
 * UNDO
 * ```ts
 * import { history } from "jods/history";
 * const notesHistory = history(notes);
 * ```
 *
 * - `undo()`, `redo()`, `canUndo`, `canRedo`, `currentIndex`, `length` (reactive), `travelTo(n)`, `clear()`.
 * - It takes back only what this page did. What others changed stays.
 * - One turn is one step (microtask). Typed text: one step until a 1 s pause or other write.
 *   Paste/delete: new step. Counter: `${h.currentIndex} / ${h.length}`; latest: `travelTo(h.length)`.
 * - `history(notes, { maxEntries })`: 50. Replace a `Date`: a change inside it is no step. A write
 *   after `undo()` drops redo.
 */
export {};
