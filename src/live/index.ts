/**
 * Coding agents: `AGENTS.d.ts` in this package has the main entries on one page, with examples.
 *
 * Saving and sharing. `persist(board, "board")` keeps a store on this device, `sync(board, "/live")` shares it with everybody.
 * The server uses `persist()` and `serve()` from `jods/live/server`.
 *
 * Everybody changes the store at once and waits for nobody. In the end all have the same. What was changed without a
 * connection arrives later, and `persist()` keeps it on the device until then. Undo takes back only what was done here.
 */
import { record } from "./changes";
import { equal } from "./equal";
import { page, stop } from "./page";
import { saved } from "./saved";

/** The other side, as text: a `WebSocket`, or with `postMessage` a `BroadcastChannel`, a `MessagePort` or a place to save. */
export interface Link {
  /** To a server. */
  send?: (text: string) => void;
  /** To somebody who is no server: all sides are equal. */
  postMessage?: (text: any) => void;
  addEventListener: (type: "message" | "open" | "close", fn: (event: any) => void) => void;
  removeEventListener?: (type: "message" | "open" | "close", fn: (event: any) => void) => void;
  readyState?: number | string;
  /** How much is not sent yet. A page that has stopped reads nothing: the server ends its connection when that gets too much. */
  bufferedAmount?: number;
  /** A `MessagePort` hears nothing before this. */
  start?: () => void;
  close?: () => void;
}
/** Ends it. Subscribers and `render()` can follow both values. */
export interface Stop {
  (): void;
  /** Is there a connection? */
  readonly open: boolean;
  /** How many changes are not with the server yet. */
  readonly waiting: number;
}
/**
 * Keeps a store on this device: `persist(todos, "todos")`. What is saved is there before it returns, and from then on each
 * change is saved. Tabs with the same key follow each other. `sessionStorage` as the third argument: only for this tab.
 *
 * Nothing has to be checked or caught. Damaged data is skipped, and the page begins with the first values. In a list made with
 * `listOf()` every saved row is whole. When the device is full or does not allow it, all goes on without saving, and `open` is
 * false: `const saved = persist(...)`, `saved.open`. Subscribers and `render()` can follow that. `saved()` ends it.
 *
 * What should not be saved goes into a store of its own.
 */
export function persist(store: object, key: string | Link, storage?: Storage, onError?: (error: Error) => void): (() => void) & { readonly open: boolean } {
  const link: Link & { state?: { open: boolean; waiting: number } } = typeof key === "string" ? saved(key, storage, onError) : key;
  return stop(link.state || { open: true, waiting: 0 }, equal(link, record(store)));
}
/**
 * Shares a store with everybody: `sync(todos, "/live")`. `to` is the address of a server that uses `serve()`, or a function that
 * opens the connection. It is opened again when it ends. Or it is a channel to other tabs, windows and workers.
 *
 * Without a connection all goes on, and what was changed arrives later. With `persist()` also after a reload.
 */
export function sync(store: object, to: string | Link | (() => Link)): Stop {
  const r = record(store), link = to as Link;
  if (link.postMessage) return stop({ open: true, waiting: 0 }, equal(link, r));
  return page(typeof to === "string" ? () => new WebSocket(new URL(to, globalThis.location?.href).href.replace(/^http/, "ws")) : typeof to === "function" ? to : () => link, r);
}
