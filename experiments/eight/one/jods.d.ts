/**
 * This page is all of jods. Everything is imported from "jods", and there is nothing else to read in this package.
 *
 * ```ts
 * import { define, html, listOf, persist, store } from "jods";
 *
 * const notes = store({ list: listOf({ text: "", done: false }) });
 * persist(notes, "notes");
 *
 * define("my-notes", () => html`
 *   <ul>${notes.list.map((note) => html`
 *     <li key=${note.id}>
 *       <input type="checkbox" .checked=${note.done} @change=${() => (note.done = !note.done)} />
 *       <input .value=${note.text} @input=${(event) => (note.text = event.target.value)} />
 *     </li>`)}
 *   </ul>
 *   <button @click=${() => notes.list.push({ text: "New" })}>Add</button>`);
 * ```
 */
import type * as inside from "./inside/index.js"; // how TypeScript works it out, nothing to read there
import type { JodsElementConstructor, JodsRenderResult } from "./inside/element.js";

// ---- State ----

/**
 * State as a plain object. Change it directly, also deep inside and with array methods. The next line already sees it, and the page
 * is drawn once after your code. Types come from the first values.
 */
export declare function store<T extends object>(first: T): Store<T>;
export type Store<T extends object> = inside.StoreData<T> & inside.Store<inside.StoreData<T>>;

/**
 * A list whose rows are always whole, and have an `id: string`:
 *
 * ```ts
 * const trip = store({
 *   items: listOf({ name: "", packed: false, weight: null as number | null }),
 *   left: computed((): number => trip.items.filter((item) => !item.packed).length),
 * });
 * trip.items.push({ name: "Tea" }); // { id: "…", name: "Tea", packed: false, weight: null }
 * trip.left; // 1, read like any other value
 * type Item = (typeof trip.items)[number];
 * ```
 *
 * That holds for saved rows, and for those of another tab or a server, too. A missing field, or one of another kind, gets its first
 * value. `null` is fine everywhere. What is no row is left out. A copy of a row gets an `id` of its own. A first value can be a
 * `listOf()` too, for example the cards of a column.
 */
export declare function listOf<T extends object>(row: T, rows?: Partial<Row<T>>[]): ListOf<T>;
export type Row<T> = inside.Row<T>;
export type ListOf<T> = inside.ListOf<T>;

/** A value in a store that follows from others. Give its function a return type. Outside of a store you call it: `total()`. */
export declare function computed<T>(fn: () => T): inside.ComputedValue<T>;

/** Runs `fn` now, and after each change of what it read, or of anything in `store` if it read nothing. Gives a function that ends it. */
export declare function onUpdate(store: object, fn: () => void): () => void;

/** A plain copy, for example to send it. */
export declare function json<T extends object>(store: T): T;

/** What waits until your code is done (drawing, saving, `onUpdate`) happens now. For tests, and to focus an element that is new. */
export declare function flush(): void;

// ---- Page ----

/**
 * A component: `define("my-app", () => html`...`)`, then `<my-app></my-app>` anywhere. It is drawn again when a value that it read changes.
 * With props and their first values: `define("note-card", { note: null as Note | null }, ({ note }) => html`<p>${note?.text}</p>`)`, and
 * `<note-card .note=${note}></note-card>`.
 */
export declare function define(name: string, render: (el: JodsElement) => JodsRenderResult): void;
export declare function define<P extends object>(name: string, props: P, render: (el: JodsElement & P) => JodsRenderResult): void;

/**
 * - `${value}` a text, a template or a list. `null`, `undefined`, `false`, `""`: nothing. Never read as HTML
 * - `.value=${text}`, `.checked=${on}` a property, for fields, objects and lists
 * - `?disabled=${busy}` an attribute that is there or not. `class="card ${size}"` any other
 * - `@click=${() => ...}` an event. `event` needs no type: `event.target.value`. A `<form @submit>` does not reload the page
 * - `key=${row.id}` on the first element of a row: it keeps its elements, its focus and its text when rows move
 *
 * A field that somebody types into keeps its caret. Write each letter to a store with `@input`, or the next drawing brings the old text back.
 */
export declare function html(strings: TemplateStringsArray, ...values: inside.HtmlValue[]): HtmlResult;
export type HtmlResult = inside.HtmlResult;

/** Shows a template in any element, without a component. */
export declare function render(root: ParentNode, result: HtmlResult): void;

/**
 * A component as a class, when each element has state of its own, or has to start and stop something:
 *
 * ```ts
 * class LiveClock extends JodsElement<typeof LiveClock.props> {
 *   static props = { zone: "UTC" };
 *   state = store({ now: Date.now() });
 *   onconnect() {
 *     const timer = setInterval(() => (this.state.now = Date.now()), 1000);
 *     this.signal.addEventListener("abort", () => clearInterval(timer)); // `signal` ends when it leaves the page
 *   }
 *   render() { return html`<time>${new Date(this.state.now).toLocaleTimeString([], { timeZone: this.zone })}</time>`; }
 * }
 * LiveClock.define("live-clock");
 * ```
 *
 * Also: `ondisconnect()`, `onrender()` after each drawing, and `static styles = "..."` with `static shadow = true`.
 */
export declare const JodsElement: JodsElementConstructor;
export type JodsElement = import("./inside/element.js").JodsElement;

// ---- Save, undo, server ----

/**
 * Keeps a store in `localStorage`: `persist(notes, "notes")`. What was saved is there before it returns. Other tabs follow.
 *
 * There is nothing to check or to catch. Damaged data is skipped. When the storage is full or blocked, the page goes on without saving,
 * and `open` of what it returns is false. What should not be saved goes into another store.
 */
export declare function persist(store: object, key: string, storage?: Storage): (() => void) & { readonly open: boolean };

/** Shares a store with everybody, through a server that uses `serve()` from "jods/server": `sync(notes, "/live")`. */
export declare function sync(store: object, url: string): (() => void) & { readonly open: boolean; readonly waiting: number };

/**
 * Undo and redo for a store, for what was done on this page. Call it after `persist()`.
 *
 * All that one event writes is one step. All that somebody types into a field is one step until they leave it or press Enter, so there is
 * nothing to do on focus or blur. In a `<textarea>` a pause of a second begins a new step. Both values can be read in `render()`.
 */
export declare function history(store: object, options?: { /** 50 if you say nothing */ maxEntries?: number }): {
  undo(): void;
  redo(): void;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  /** Forgets all steps. */
  clear(): void;
};

/**
 * A value from a server that follows your stores:
 *
 * ```ts
 * const found = ask(async (get) => {
 *   const text = search.text.trim();
 *   if (!text) return [];
 *   await get.wait(300); // until nobody has typed for so long
 *   return get<Product[]>(`/api/products?q=${encodeURIComponent(text)}`); // fetch, and the JSON of the answer
 * });
 * html`${found.busy ? "Searching" : found.error ? "That failed" : found.value?.map(product)}`;
 * ```
 *
 * It asks now, and again when something changes that it read before its first `await`. An older answer that comes late is dropped.
 * `{ every: 5000 }` asks again 5 seconds after each answer. `value` stays when that fails, and `busy` stays false. Make it next to the
 * store, not in a drawing. The function gets its last answer too: `ask<Row[]>(async (get, last = []) => [...last, ...more])`.
 */
export declare function ask<T>(fn: (get: Get, last: T | undefined) => Promise<T> | T, options?: { every?: number }): {
  /** The last good answer. Gone when it asked for something new and that failed. */
  readonly value: T | undefined;
  /** It waits or asks for what is in the stores now. Until then `value` is the older answer. */
  readonly busy: boolean;
  /** Why the last try failed. */
  readonly error: AskError | undefined;
  /** Asks again, now. */
  again(): void;
  stop(): void;
};

/**
 * Something to send:
 *
 * ```ts
 * const send = action(async (post) => {
 *   const { number } = await post<{ number: string }>("/api/orders", { json: { email: form.email } });
 *   Object.assign(form, { email: "", number });
 * });
 * html`<button ?disabled=${send.busy} @click=${() => send()}>Send</button> ${send.error && (send.error.data?.error ?? "That failed")}`;
 * ```
 *
 * `await send()` is true when it worked. It never throws. Two calls at the same time both run, so disable the button.
 */
export declare function action<A extends unknown[]>(fn: (post: Get, ...args: A) => unknown): {
  (...args: A): Promise<boolean>;
  readonly busy: boolean;
  readonly error: AskError | undefined;
};

export interface Get {
  /** Like `fetch()`. Gives the JSON of the answer, or throws an `AskError`. `json` is sent as the body. In `action()`, or with a body, it is a POST. */
  <T = unknown>(url: string, init?: RequestInit & { json?: unknown }): Promise<T>;
  wait(ms: number): Promise<void>;
  readonly signal: AbortSignal;
}

/** `status` is 0 without an answer. `data` is what the server sent with it: its JSON, or a text. */
export declare class AskError extends Error {
  readonly status: number;
  readonly data: any;
}
