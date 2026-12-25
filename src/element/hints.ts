/**
 * Hints for `jods/element` in development: something that would not show, or
 * would go wrong, without an error. Call these only behind
 * `process.env.NODE_ENV !== "production"`, so the published build has none of it.
 *
 * Nothing here may change what an element does: no extra render, event or
 * error. And a wrong hint is worse than none: if a check can be wrong for code
 * that works, leave it out.
 */
import { changed, stop, untracked as quietly, watch, type Watcher } from "../core/store/engine";
import type { Rows } from "../html/row";

const said = new Set<string>(); // said: hints given so far
/** Say it once per kind of element, not once per render. */
function hint(el: Element, text: string): void {
  text = "[jods/element] <" + el.localName + "> " + text;
  if (!said.has(text)) console.warn(text);
  said.add(text);
}

/** `define("x-app", () => ...)`: the browser's own error does not say what to write. */
export function checkClass(name: string, ctor: any): void {
  if (customElements.get(name)) return; // define() does nothing then
  if (typeof ctor != "function" || !ctor.prototype)
    console.warn(
      '[jods/element] define("' +
        name +
        '", ...) needs a class, not a function that renders. Write: class MyApp extends JodsElement { render() { return html`...`; } } MyApp.define("' +
        name +
        '");'
    );
}

const isView = (x: any): boolean => !!x?.[Symbol.for("jods.render")];

const seen = new WeakSet<object>(); // seen: templates looked at
/** A computed as text in a template shows its source code. */
function checkValues(el: Element, v: any, r: Node): void {
  // v: render result or a value in it; r: render root
  // Rows mostly share one template, so the first and the last will do
  if (Array.isArray(v)) return [v[0], v[v.length - 1]].forEach((x) => checkValues(el, x, r));
  if (!isView(v) || !v.strings) return;
  const known = seen.has(v.strings);
  seen.add(v.strings);
  v.values.forEach((x: any, i: number) => {
    if (/=\s*["']?$/.test(v.strings[i])) return; // an attribute, property or event
    if (typeof x != "function") checkValues(el, x, r);
    else if (
      !known &&
      x[Symbol.for("jods.cv")] && // cv: computed
      r.textContent!.includes(Function.prototype.toString.call(x))
    )
      hint(el, "shows the source code of a computed. Call it in the template: ${total()}, not ${total}.");
  });
}

/** What render() returned is not shown. */
export function checkResult(el: Element, v: any): void {
  const r: ParentNode = (el as any)._root; // r: render root
  // The element must not follow what only these checks read
  quietly(() => { try {
    if (Array.isArray(v) && v.flat(9).some(isView) && r.textContent!.includes("[object Object]"))
      hint(
        el,
        "render() returned a list of html templates, which shows as [object Object]. Return html`${list}` instead."
      );
    else if (typeof v == "string" && /^\s*<[a-z]/i.test(v) && !r.childNodes.length)
      hint(el, "render() returned a string of HTML, which the element does not show. Return html`...` from jods/html instead.");
    checkValues(el, v, r);
  } catch {
    // A value that cannot be looked at gets no hint
  } });
}

const sent = new WeakSet<Event>(); // sent: submit events looked at
const has = (x: Element | null, name: string): boolean =>
  !!x && Element.prototype.hasAttribute.call(x, name); // a field can be named "hasAttribute"
const fieldsOf = Object.getOwnPropertyDescriptor(
  globalThis.HTMLFormElement?.prototype || {},
  "elements"
)?.get;

/** A form that loads the page again and sends nothing. */
export function checkForms(el: Element): void {
  if (!fieldsOf) return; // no real DOM
  const root: EventTarget = (el as any)._root;
  root.addEventListener("submit", (e) => {
    const form = e.target as HTMLFormElement;
    const by: any = (e as SubmitEvent).submitter; // by: the button that sent it; missing when a script made the event
    if (sent.has(e) || by === undefined) return;
    sent.add(e); // elements around this one hear it too
    if (
      by?.type == "image" || // sends where it was clicked
      ["action", "method", "target"].some((a) => has(form, a) || has(by, "form" + a)) ||
      // A field with a name can be sent, now or another time. So can a custom element.
      [by, ...fieldsOf.call(form)].some((x) => has(x, "name") || x?.localName.includes("-"))
    )
      return;
    // Only when the browser asks for the data of this form, finds none, and then
    // leaves the page: a router may still take over. A browser without
    // `navigation` cannot tell us, so it gets no hint.
    const nav = (globalThis as any).navigation;
    let data: FormData | undefined, timer: any;
    const read = (f: Event) => {
      if (f.target === form) data = (f as FormDataEvent).formData;
    };
    const stop = () => {
      clearTimeout(timer);
      root.removeEventListener("formdata", read);
      nav?.removeEventListener("navigate", leave);
      nav?.removeEventListener("navigatesuccess", stop); // a router did it
      nav?.removeEventListener("navigateerror", stop); // cancelled
    };
    const leave = (n: Event) => {
      timer = setTimeout(() => {
        stop();
        if (!e.defaultPrevented && !n.defaultPrevented && !nav.transition && data && ![...(data as any)].length)
          hint(
            el,
            'has a form that loaded the page again, so state that is not saved is lost. If you did not want that, add @submit=${...} to the form, or type="button" to the button.'
          );
      });
    };
    root.addEventListener("formdata", read);
    nav?.addEventListener("navigate", leave, { once: true });
    nav?.addEventListener("navigatesuccess", stop);
    nav?.addEventListener("navigateerror", stop);
    // Sent to a new tab (Ctrl+click), or prevented: a later navigation is not the form's
    setTimeout(() => timer || stop(), 100);
  });
}

/** Functions given to row() that have had their hint. */
const hinted = new WeakSet<object>();
/** Do two templates show something different? */
const differ = (a: any, b: any): boolean => {
  if (a?.strings) return a.strings !== b?.strings || a.values.some((v: any, i: number) => differ(v, b.values[i]));
  if (Array.isArray(a)) return !Array.isArray(b) || a.length !== b.length || a.some((v: any, i: number) => differ(v, b[i]));
  return typeof a !== typeof b || !(Object.is(a, b) || typeof a === "function" || (a && b && typeof a === "object"));
};

/** The rows of row() that were not drawn again: would they be the same now? */
export function checkRows(el: Element, rows: Rows | undefined): void {
  for (const [fn, items] of rows?.now || [])
    rows!.each(new Map([[fn, items]]), (row) => {
      if (hinted.has(fn) || !row.on || row.e || changed(row)) return;
      const w: Watcher = { on: 1, a: 1, l: [], f() {} };
      try {
        if (!differ(row.v, watch(w, () => (fn as any)(row.k, row.i)))) return;
        hinted.add(fn);
        console.warn(
          `[jods/html] <${el.localName}>: the function in row() ${fn.name || String(fn).slice(0, 60)} gives another result for the same data, so its rows can show old values. It uses something that is not in a store. Put that into a store, or take row() away.`
        );
      } catch {
        /* the next drawing reports it */
      } finally {
        stop(w);
      }
    });
}
