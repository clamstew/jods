/**
 * Tiny hyperscript helper (`jods/h`).
 *
 * HTML elements only. For SVG use `jods/html` or `document.createElementNS`.
 * Import from `jods/h` so unused apps pay 0 bytes on `jods` / `jods/element`.
 */

export type HChild =
  | Node
  | string
  | number
  | bigint
  | boolean
  | null
  | undefined
  | readonly HChild[];

export type HProps = Record<string, unknown> | null;

const hasOwn = Object.prototype.hasOwnProperty; // hasOwn: hasOwnProperty

function append(el: HTMLElement, children: readonly unknown[]): void {
  for (let i = 0; i < children.length; i++) {
    const c = children[i];
    if (c == null || c === true || c === false) continue;
    if (Array.isArray(c)) append(el, c);
    else if ((c as Node).nodeType) el.appendChild(c as Node);
    else el.appendChild(document.createTextNode(String(c)));
  }
}

/**
 * Create an HTML element.
 *
 * `h(tag, props?, ...children)`: pass `null` for props when you only have children.
 * Known HTML tags and custom elements declared on `HTMLElementTagNameMap` infer
 * their element type. Other string tags return `HTMLElement`.
 *
 * Props:
 * - `on*` with a function → `addEventListener(name.slice(2), fn)`
 * - `.prop` → DOM property, applied after children (`<select .value>` works)
 * - otherwise HTML attributes (`false` / `null` / `undefined` remove; `true` sets `""`)
 * - `aria-*` writes `true` and `false` as `"true"` and `"false"`; `null` / `undefined` still remove
 *
 * Children: skip `null` / `undefined` / `false` / `true`; flatten arrays; append
 * `Node`s; stringify other primitives as text.
 */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props?: HProps,
  ...children: HChild[]
): HTMLElementTagNameMap[K];
export function h(
  tag: string,
  props?: HProps,
  ...children: HChild[]
): HTMLElement;
export function h(
  tag: string,
  props?: HProps,
  ...children: HChild[]
): HTMLElement {
  const el = document.createElement(tag);
  if (props) {
    for (const k in props) {
      if (!hasOwn.call(props, k) || k[0] === ".") continue;
      const v = props[k];
      if (k[0] === "o" && k[1] === "n" && typeof v === "function") {
        el.addEventListener(k.slice(2), v as EventListener);
      } else {
        // a: aria-* attribute
        const a = /^aria-/i.test(k);
        if (v == null || (v === false && !a)) el.removeAttribute(k);
        else el.setAttribute(k, v === true && !a ? "" : String(v));
      }
    }
  }
  append(el, children);
  if (props) {
    for (const k in props) {
      if (!hasOwn.call(props, k) || k[0] !== ".") continue;
      (el as any)[k.slice(1)] = props[k];
    }
  }
  return el;
}
