// One place for everything that a page needs, and two short forms.
import { store } from "jods";
import { JodsElement } from "jods/element";
import { persist } from "jods/persist/local";
import type { HtmlResult } from "./html/index";
export { computed, store } from "jods";
export { batch } from "jods/batch";
export { history } from "jods/history";
export { bind, html } from "./html/index";

class View extends JodsElement {
  static props = { view: null as null | (() => HtmlResult) };
  render() {
    return (this as any).view();
  }
}
/** Shows a view in an element, now and after each change of what it read. */
export function mount(where: string | Element, view: () => HtmlResult) {
  if (!customElements.get("jods-view")) View.define("jods-view");
  const root = typeof where === "string" ? document.querySelector(where) : where;
  if (!root) throw new Error(`mount: there is no ${where} in the page`);
  root.replaceChildren(Object.assign(document.createElement("jods-view"), { view }));
}

const examples = new WeakMap<object, any>();
/** An empty list. The example says how its items look: for TypeScript, and to check what was saved. */
export function listOf<T>(example: T): T[] {
  const list: T[] = [];
  examples.set(list, example);
  return list;
}
const fits = (like: any, value: any): boolean =>
  Array.isArray(like)
    ? Array.isArray(value) && value.every((item) => !examples.has(like) || fits(examples.get(like), item))
    : like && typeof like === "object"
      ? !!value && typeof value === "object" && Object.keys(like).every((key) => fits(like[key], value[key]))
      : typeof like === typeof value;

/** A store that stays in localStorage and follows other tabs. What does not look like `initial` is not taken. */
export function saved<T extends object>(key: string, initial: T): ReturnType<typeof store<T>> {
  const lists = { ...initial };
  const data = store(initial);
  persist(data, key, { validate: (value: any) => fits(lists, value) });
  return data;
}
