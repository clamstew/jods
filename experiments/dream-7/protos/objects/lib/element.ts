import { stop, watch, type Reader } from "./index";
import { paint } from "./paint";

const kebab = (name: string) => name.replace(/[A-Z]/g, "-$&").toLowerCase();
const isText = (value: unknown) => /^(st|nu|bo)/.test(typeof value); // string, number, boolean: also as an attribute
const waiting = new Set<JodsElement>();
let count = 0;
const flush = () => {
  // Parents first: they are older, and may remove a child.
  const all = [...waiting].sort((a, b) => a._n - b._n);
  waiting.clear();
  for (const one of all) one.isConnected && one._draw();
};

const setUp = (Class: any) => {
  if (Object.hasOwn(Class, "_names")) return Class._names;
  const names: Record<string, string> = (Class._names = {});
  for (const key of Object.keys(Class.props || {})) {
    if (isText(Class.props[key])) names[kebab(key)] = key;
    Object.defineProperty(Class.prototype, key, {
      get() {
        return this._values[key];
      },
      set(value) {
        if (Object.is(this._values[key], value)) return;
        this._values[key] = value;
        this.update();
      },
    });
  }
  return names;
};

const sheet = (css: any) => {
  if (typeof css !== "string") return css;
  const made = new CSSStyleSheet();
  made.replaceSync(css);
  return made;
};

export class JodsElement extends HTMLElement {
  declare static props?: Record<string, any>;
  declare static shadow?: boolean | ShadowRootInit;
  declare static styles?: any;
  declare static _sheets?: CSSStyleSheet[];
  declare _root?: any;
  declare _stop?: AbortController;
  _n = 0;
  _values: any = { ...(this.constructor as any).props };
  _reader: Reader = { on: new Set(), run: () => this.update() };
  render?(props?: any): unknown;
  onconnect?(): void;
  ondisconnect?(): void;
  onrender?(): void;

  static get observedAttributes() {
    return Object.keys(setUp(this));
  }
  static define<T extends typeof JodsElement>(this: T, tag: string): T {
    define(tag, this);
    return this;
  }
  get root(): ShadowRoot | this {
    return this._root || this;
  }
  get signal(): AbortSignal {
    return (this._stop ||= new AbortController()).signal;
  }
  attributeChangedCallback(name: string, _: any, text: string | null) {
    const Class = this.constructor as any;
    const key = setUp(Class)[name];
    const normal = Class.props[key];
    (this as any)[key] =
      typeof normal === "boolean" ? text !== null : text === null ? normal : typeof normal === "number" ? +text : text;
  }
  connectedCallback() {
    const { shadow, styles, props } = this.constructor as typeof JodsElement;
    if (!this._root) {
      // A property that was set before the class was defined
      for (const key of Object.keys(props || {}))
        if (Object.hasOwn(this, key)) {
          const value = (this as any)[key];
          delete (this as any)[key];
          (this as any)[key] = value;
        }
      this._root = shadow ? this.attachShadow(shadow === true ? { mode: "open" } : shadow) : this;
      if (styles) this._root.adoptedStyleSheets = (this.constructor as any)._sheets ||= [styles].flat(9).map(sheet);
    }
    this._n = ++count;
    this.onconnect?.();
    this._draw();
  }
  connectedMoveCallback() {} // moved in a list: nothing to do
  disconnectedCallback() {
    stop(this._reader);
    this._stop?.abort();
    this._stop = undefined;
    this.ondisconnect?.();
  }
  _draw() {
    waiting.delete(this);
    watch(this._reader, () => this.render && paint(this._root, this.render(this)));
    this.onrender?.();
  }
  update() {
    if (!this._root) return;
    if (!waiting.size) queueMicrotask(flush);
    waiting.add(this);
  }
}
export function define(tag: string, Class: any) {
  if (!customElements.get(tag)) customElements.define(tag, Class);
}
