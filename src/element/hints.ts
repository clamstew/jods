/**
 * Hints for `jods/element` in development: something that would not show, or
 * would go wrong, without an error. Call these only behind
 * `process.env.NODE_ENV !== "production"`, so the published build has none of it.
 *
 * Nothing here may change what an element does: no extra render, event or
 * error. And a wrong hint is worse than none: if a check can be wrong for code
 * that works, leave it out.
 */
import { NODE, top, untracked as quietly } from "../core/store/engine";

const said = new Set<string>(); // said: hints given so far
/** Say it once per kind of element, not once per render. */
function hint(el: Element, text: string): void {
  text = "[jods/element] <" + el.localName + "> " + text;
  if (!said.has(text)) console.warn(text);
  said.add(text);
}

/** What is given to `define()`: otherwise there is no error, or one that does not say what to write. */
export function checkDefine(name: string, ctor: any, render: any, base: unknown): void {
  const say = (what: string) => console.warn('[jods/element] define("' + name + '", ...) ' + what);
  if (ctor === base)
    say('is a function of jods/element: import { define } from "jods/element". JodsElement.define() is for a class: MyApp.define("' + name + '").');
  else if (typeof ctor == "function" && ctor.prototype instanceof HTMLElement) return;
  else if (typeof ctor == "function" && render !== ctor)
    say('takes the props before the function: define("' + name + '", { size: 40 }, ({ size }) => html`...`).');
  else if (typeof render != "function")
    say("needs a function that returns html`...`, or a class that extends JodsElement.");
  else if (/^class\b/.test(Function.prototype.toString.call(render)))
    say("got a class that does not extend JodsElement: class MyApp extends JodsElement { ... }.");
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
    else if (typeof v == "function")
      hint(el, "render() returned a function, which the element does not show. Return html`...` itself. What each element has of its own goes into its fields: define(name, { open: false }, render).");
    checkValues(el, v, r);
  } catch {
    // A value that cannot be looked at gets no hint
  } });
}

const sent = new WeakSet<Event>(); // sent: submit events looked at
const has = (x: Element | null, name: string): boolean =>
  !!x && Element.prototype.hasAttribute.call(x, name); // a field can be named "hasAttribute"
/** A form that loads the page again and sends nothing. */
export function checkForms(el: Element): void {
  const fieldsOf = Object.getOwnPropertyDescriptor(
    globalThis.HTMLFormElement?.prototype || {},
    "elements"
  )?.get;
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

type OwnBag = {
  d: number; // d: drawing
  g: number; // g: paint generation
  r: Record<string, 1>; // r: fields render() read
  w: Record<string, number>; // w: paint generation of a write waiting to warn
};
const bags = new WeakMap<Element, OwnBag>(); // bags: own-field watch state
const wrapped = new WeakMap<Element, Set<string>>(); // wrapped: fields already given a setter
const ownSaid = new WeakMap<object, Set<string>>(); // ownSaid: fields that already warned, by constructor

const saidField = (ctor: object, key: string): boolean => !!ownSaid.get(ctor)?.has(key);
const markField = (ctor: object, key: string): void => {
  let keys = ownSaid.get(ctor);
  if (!keys) ownSaid.set(ctor, (keys = new Set()));
  keys.add(key);
};

const plainOwn = (v: any): boolean => {
  if (typeof v == "function") return false;
  if (v == null || typeof v != "object") return true;
  if (v[NODE] || typeof v.subscribe == "function" || v.nodeType) return false; // a store or a DOM node
  const p = Object.getPrototypeOf(v); // p: prototype
  return Array.isArray(v) || p === Object.prototype || p === null;
};

function wrapOwn(el: any, key: string, bag: OwnBag): void {
  let keys = wrapped.get(el);
  if (!keys) wrapped.set(el, (keys = new Set()));
  if (keys.has(key) || key[0] == "_" || key == "store" || key == "stores") return;
  const props = el.constructor?.props;
  if (props && key in props) return;
  const desc = Object.getOwnPropertyDescriptor(el, key);
  if (!desc || !desc.configurable || desc.writable === false || desc.get || desc.set || !plainOwn(desc.value))
    return;
  keys.add(key);
  let v = desc.value; // v: the field value
  Object.defineProperty(el, key, {
    configurable: true,
    enumerable: desc.enumerable,
    get() {
      if (bag.d) bag.r[key] = 1;
      return v;
    },
    set(n) {
      if (Object.is(v, n)) return;
      v = n;
      const ctor = el.constructor; // ctor: element constructor
      if (bag.d || !bag.r[key] || bag.w[key] == bag.g || saidField(ctor, key)) return;
      const g = bag.g; // g: paint generation at the write
      bag.w[key] = g;
      setTimeout(() => {
        if (bag.w[key] == g) delete bag.w[key];
        if (bag.g != g || bag.d) return;
        if (saidField(ctor, key)) return;
        markField(ctor, key);
        const cls = ctor?.name || el.localName; // cls: element class
        console.warn(
          "[jods/element] <" +
            el.localName +
            "> " +
            cls +
            "." +
            key +
            " changed and nothing re-rendered. Own fields are not reactive, and neither are in-place changes to an array or object. This warning only detects assignments to the field itself. Use state = store({ " +
            key +
            ": ... }) and this.state." +
            key +
            ". For bookkeeping, use _" +
            key +
            " or #" +
            key +
            "."
        );
      });
    },
  });
}

/** Wrap own plain fields so a later write can warn if render() read them. */
export function beginOwnPaint(el: Element): void {
  let bag = bags.get(el);
  if (!bag) bags.set(el, (bag = { d: 0, g: 0, r: {}, w: {} }));
  bag.r = {};
  for (const key of Object.keys(el)) wrapOwn(el, key, bag);
  bag.d = 1;
  bag.g++;
}

/** render() and onrender() finished. Writes after this can warn. */
export function endOwnPaint(el: Element): void {
  const bag = bags.get(el);
  if (bag) bag.d = 0;
}

const lightSaid = new WeakSet<object>(); // lightSaid: classes that already heard about Light DOM slots

const inHost = (host: Element, node: Node): boolean => {
  for (let p = node.parentNode; p && p !== host; p = p.parentNode)
    if ((p as Element).localName?.includes("-")) return false;
  return true;
};

/** Light DOM has no slot projection, and the first paint replaces authored children. */
export function checkLightSlots(el: Element): void {
  const ctor = el.constructor;
  if (lightSaid.has(ctor) || (ctor as any).shadow || (el as any).shadowRoot) return;
  let found = false;
  try {
    for (const slot of Array.from(el.querySelectorAll("slot")))
      if (inHost(el, slot)) found = true;
    if (!found)
      for (const node of Array.from(el.querySelectorAll("[slot]")))
        if (node !== el && inHost(el, node)) found = true;
  } catch {
    return;
  }
  if (!found) return;
  lightSaid.add(ctor);
  hint(
    el,
    "uses <slot> or a slot attribute in Light DOM, where slots do not project. The first render also replaces authored children. Set static shadow = true to use <slot>, or in build() save the children with this.kids = [...this.childNodes] and put ${this.kids} in the html template."
  );
}

const oldSaid = new WeakSet<object>(); // oldSaid: classes already told about 6.x leftovers
const storeSaid = new WeakSet<object>(); // storeSaid: classes already told about an unread store field
/** Did this paint read that jods store? A nested object counts as its root store. */
const readStore = (el: any, value: any): boolean => {
  if (Array.isArray(value)) return value.every((item) => readStore(el, item));
  const node = value && typeof value == "object" ? value[NODE] : 0; // node: the store node, if this is a jods store
  if (!node) return true; // a plain field named store is not the 6.x leftover
  const src = top(node.s), log = el._s?.l; // src: root store; log: what this paint read
  if (!log) return false;
  for (let i = 0; i < log.length; i += 3) if (log[i]?.s && top(log[i].s) === src) return true;
  return false;
};
/** 6.x `static hydrate = true` does nothing in 7.0. */
export function checkSix(el: Element): void {
  const ctor = el.constructor; // ctor: element class
  if (oldSaid.has(ctor)) return;
  if ((ctor as { hydrate?: unknown }).hydrate !== true) return;
  oldSaid.add(ctor);
  hint(
    el,
    "`static hydrate = true` does nothing: delete it. With html from jods/html/hydrate, each element takes over the HTML that is there."
  );
}
/** After the first paint: 6.x `store =` only when that field holds a jods store that render() did not read. */
export function checkSixStore(el: Element): void {
  const ctor = el.constructor; // ctor: element class
  if (storeSaid.has(ctor)) return;
  storeSaid.add(ctor); // first paint only: a later paint may read less
  const store = Object.hasOwn(el, "store") && !readStore(el, (el as any).store); // store: unread leftover
  const stores = Object.hasOwn(el, "stores") && !readStore(el, (el as any).stores); // stores: unread leftover list
  if (!store && !stores) return;
  hint(
    el,
    "`store =` or `stores =` does nothing: delete it. An element follows what its render() reads. A store from another library: listen in onconnect() and call this.update()."
  );
}

/** A list or object in `static props` belongs to all elements of the class. So it is frozen, and a warning says how to do it. */
export function checkDefaults(props: Record<string, unknown>): void {
  const seen = new WeakSet<object>();
  const own = (v: any) => {
    if (!v || typeof v != "object" || v[NODE] || typeof v.subscribe == "function") return false; // a store
    const proto = Object.getPrototypeOf(v);
    return Array.isArray(v) || proto === Object.prototype || proto === null;
  };
  const freeze = (v: any): void => {
    if (!own(v) || seen.has(v)) return;
    seen.add(v);
    for (const k of Object.keys(v)) freeze(v[k]);
    Object.freeze(v);
  };
  for (const key in props) {
    const v = props[key];
    if (!own(v)) continue;
    if (!Object.isFrozen(v))
      console.warn(
        '[jods/element] static props "' +
          key +
          '" is a shared mutable default. Replace it immutably (this.' +
          key +
          " = ...) or use a store() for mutable collections."
      );
    freeze(v);
  }
}
