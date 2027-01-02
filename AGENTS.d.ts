/**
 * jods on one page, for coding agents.
 * A whole small app is in USAGE.md.
 *
 * STATE
 * ```ts
 * import { computed, listOf, onUpdate, store } from "jods";
 *
 * const notes = store({
 *   list: listOf({ text: "", pinned: false }), // rows are whole, and have an id. type Note = (typeof notes.list)[number]
 *   pinned: computed((): number => notes.list.filter(n => n.pinned).length),
 * });
 * notes.list.push({ text: "Hi" }); // change directly. { id: "…", text: "Hi", pinned: false }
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
 * import { h } from "jods/h";
 * import { JodsElement } from "jods/element";
 *
 * class NoteCount extends JodsElement {
 *   n = h("b");
 *   build(root: ParentNode) { root.append(this.n); }
 *   render() { this.n.textContent = String(notes.list.length); }
 * }
 * NoteCount.define("note-count");
 *
 * class NoteTag extends JodsElement {
 *   static props = { text: "" };
 *   t = h("i");
 *   build(root: ParentNode) { root.append(this.t); }
 *   render({ text }: typeof NoteTag.props) { this.t.textContent = text; }
 * }
 * NoteTag.define("note-tag");
 *
 * class NoteCard extends JodsElement {
 *   static props = { note: null as Note | null };
 *   state = store({ open: false }); // plain fields are not reactive
 *   cardNote: Note | null = null;
 *   field = h("input", { oninput: (e: Event) => (this.cardNote!.text = (e.target as HTMLInputElement).value) });
 *   onconnect() {} // in the page. Listeners with { signal: this.signal } end by themselves
 *   ondisconnect() {}
 *   onrender() {} // after each render, with the new elements in the page: this.querySelector()
 *   build(root: ParentNode) { root.append(this.field); }
 *   render({ note }: typeof NoteCard.props) { this.cardNote = note; this.field.value = note!.text; }
 * }
 * NoteCard.define("note-card");
 * ```
 *
 * - Start with jods/h. jods/web is one import for jods, jods/element and jods/html.
 *   A component that only shows something: define("note-count", () => ...) from jods/web.
 * - render() runs again when a store value it read changes: once, right after your handler, not
 *   inside it. `this.update()` renders without a change. Keep inputs and buttons in build().
 * - The class is an HTMLElement. Do not call a method `remove`, `focus`, `click`, `title`, `hidden` or
 *   `id`: `removeNote()`, not `remove()`. jods itself uses `remove`, `update`, `root`, `signal`.
 * - No shadow. Page CSS. Bookkeeping: `_x`/`#x`.
 * - `jods/element`: `ancestor()` throws by default; `{ optional: true }` for null.
 *
 * H
 * - h(tag, props, ...children): onclick, ".value", class. Text is a child. Keep inputs in build().
 * - Lists: reconcileList from jods/list, keyed by id.
 *
 * SAVE AND SHARE
 * ```ts
 * import { persist, sync } from "jods/live";
 * persist(notes, "notes"); // here, after a reload, in every tab, also offline
 * const server = sync(notes, "/live"); // everybody else, if others change it too
 * ```
 *
 * - `persist(store, key)`: what was saved is there on the next line. Each change is saved. Nothing to check or
 *   catch: damaged data is skipped, each saved row of a `listOf()` is whole, and a full storage is no error. What
 *   should not be saved or shared, such as a filter or the selected id, goes in another one.
 *   Only this tab: `persist(draft, "draft", sessionStorage)`.
 * - `sync(store, to): Stop`. `to`: the address of a server, `() => new WebSocket(url)`, or a
 *   BroadcastChannel. `server.open`, `server.waiting` (changes not sent yet) are reactive.
 *   `server()` ends it.
 * - In Node, from `jods/live/server`: `persist(notes, "notes.jsonl")` keeps it in a file. Then for each
 *   page `serve(notes, socket, { canWrite: (path, value) => boolean })`. Who connects can read the
 *   whole store: one store for each room.
 * - Different fields: both changes stay. The same field: the later one. A row that is changed here and
 *   deleted there is deleted. Texts in a list (tags, votes) count one by one.
 * - Not `total++` for many people: give each one a row, and count. Not one list for each column of a
 *   board: one list, and a field `column`.
 *
 * UNDO
 * ```ts
 * import { history } from "jods/history";
 * const notesHistory = history(notes);
 * ```
 *
 * - `undo()`, `redo()`, `canUndo`, `canRedo`, `currentIndex`, `length` (reactive), `travelTo(n)`, `clear()`.
 * - It takes back only what this page did. What others changed stays.
 * - One turn is one step (microtask). Typed text: one step until the field is left, or Enter. In a
 *   textarea until a 1 s pause. Nothing to do on focus or blur. Counter: `${h.currentIndex} / ${h.length}`; latest: `travelTo(h.length)`.
 * - `history(notes, { maxEntries })`: 50. Replace a `Date`: a change inside it is no step. A write
 *   after `undo()` drops redo.
 *
 * ASK A SERVER
 * ```ts
 * import { action, ask } from "jods/ask";
 * const found = ask(async (get) => {
 *   const text = search.text; // read before the first await: it asks again when this changes
 *   await get.wait(300); // until nobody has typed for so long
 *   return get<Note[]>(`/api/notes?q=${encodeURIComponent(text)}`);
 * }); // found.value, .busy, .error, .again(). Late answers are dropped. { every: 5000 }: again and again
 * const save = action((post, note: Note) => post("/api/notes", { json: note })); // save(note), save.busy, save.error
 * ```
 */
export {};
