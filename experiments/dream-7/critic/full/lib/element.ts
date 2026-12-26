declare const __SAFE__: boolean, __BUILD__: boolean, __HYDRATE__: boolean;
import { stop, watch, type Reader } from "./index";
import { paint } from "./paint";

const kebab = (name: string) => name.replace(/[A-Z]/g, "-$&").toLowerCase();
const isText = (value: unknown) => /^(st|nu|bo)/.test(typeof value);
const waiting = new Set<JodsElement>();
let count = 0;
const flush = () => {
  const all = [...waiting].sort((a, b) => a._n - b._n);
  waiting.clear();
  for (const one of all) one.isConnected && one._draw();
};
const convert = (normal: any, text: string | null) => {
  if (typeof normal === "boolean") return text !== null;
  if (text === null) return normal;
  if (typeof normal !== "number") return text;
  if (!__SAFE__) return +text;
  return text.trim() === "" || Number.isNaN(+text) ? normal : +text;
};
const setUp = (Class: any) => {
  if (Object.hasOwn(Class, "_names")) return Class._names;
  const names: Record<string, string> = (Class._names = {});
  for (const key of Object.keys(Class.props || {})) {
    if (isText(Class.props[key])) names[kebab(key)] = key;
    if (__SAFE__ && Object.hasOwn(Class.prototype, key)) continue;
    Object.defineProperty(Class.prototype, key, {
      get() { return this._values[key]; },
      set(value) {
        if (Object.is(this._values[key], value)) return;
        this._values[key] = value;
        this._set[key] = 1;
        this.update();
      },
    });
  }
  return names;
};
const sheets = new Map<string, CSSStyleSheet>();
const sheet = (css: any) => {
  if (typeof css !== "string") return css;
  let made = __SAFE__ && sheets.get(css);
  if (made) return made;
  made = new CSSStyleSheet();
  made.replaceSync?.(css);
  if (__SAFE__) sheets.set(css, made);
  return made;
};
export class JodsElement extends HTMLElement {
  declare static props?: Record<string, any>;
  declare static shadow?: boolean | ShadowRootInit;
  declare static hydrate?: boolean;
  declare static styles?: any;
  declare static _sheets?: CSSStyleSheet[];
  declare _root?: any;
  declare _stop?: AbortController;
  declare store?: any;
  declare stores?: any[];
  _n = 0;
  _set: any = {};
  _times = 0;
  _keep: any; // server HTML that is still right
  _values: any = { ...(this.constructor as any).props };
  _reader: Reader = { on: new Set(), run: () => this.update() };
  render?(props?: any): unknown;
  build?(root: any): void;
  onconnect?(): void;
  ondisconnect?(): void;
  onrender?(): void;
  static get observedAttributes() { return Object.keys(setUp(this)); }
  static set observedAttributes(value) { if (__SAFE__) Object.defineProperty(this, "observedAttributes", { value, configurable: true, writable: true }); }
  static define<T extends typeof JodsElement>(this: T, tag: string): T {
    define(tag, this);
    return this;
  }
  get root(): ShadowRoot | this { return this._root || this; }
  get signal(): AbortSignal {
    if (__SAFE__ && !this.isConnected && !this._stop) return AbortSignal.abort();
    return (this._stop ||= new AbortController()).signal;
  }
  attributeChangedCallback(name: string, _: any, text: string | null) {
    const Class = this.constructor as any, key = setUp(Class)[name];
    if (key) (this as any)[key] = convert(Class.props[key], text);
  }
  connectedCallback() {
    const { shadow, styles, props, hydrate } = this.constructor as typeof JodsElement;
    if (!this._root) {
      for (const key of Object.keys(props || {})) {
        if (Object.hasOwn(this, key)) {
          const value = (this as any)[key];
          delete (this as any)[key];
          (this as any)[key] = value;
        } else if (__SAFE__ && typeof props![key] === "boolean" && !this._set[key]) this._values[key] = this.hasAttribute(kebab(key));
      }
      this._root = shadow ? (__HYDRATE__ && this.shadowRoot) || this.attachShadow(shadow === true ? { mode: "open" } : shadow) : this;
      if (styles) {
        if (!__SAFE__) this._root.adoptedStyleSheets = (this.constructor as any)._sheets ||= [styles].flat(9).map(sheet);
        else try {
          this._root.adoptedStyleSheets = [styles].flat(9).map(sheet);
        } catch (error) {
          console.error(error);
        }
      }
      if (__HYDRATE__) this._keep = hydrate && this._root.firstElementChild;
      if (__BUILD__) this.build?.(this._root);
    }
    this._n = ++count;
    if (__BUILD__) for (const one of [this.store, this.stores].flat()) one?.subscribe?.(() => this.update(), { skipInitialCall: true }) && this.signal.addEventListener("abort", one.subscribe(() => {}, { skipInitialCall: true }));
    this.onconnect?.();
    if (!__SAFE__ || this.isConnected) this._draw();
  }
  connectedMoveCallback() {}
  disconnectedCallback() {
    stop(this._reader);
    const end = this._stop;
    this._stop = undefined;
    try {
      if (!__SAFE__) end?.abort();
      this.ondisconnect?.();
    } finally {
      if (__SAFE__) end?.abort();
    }
  }
  _draw() {
    waiting.delete(this);
    if (__SAFE__) {
      if (++this._times > 8) return; // it writes what it reads: stop
      if (this._times < 2) setTimeout(() => (this._times = 0));
    }
    const draw = () => {
      const result: any = this.render?.(this);
      if (__HYDRATE__ && this._keep) {
        this._keep = 0;
        if (result?.[Symbol.for("jods.hydrate")]) result[Symbol.for("jods.render")](this._root, 1);
      } else paint(this._root, result);
      if (__BUILD__) this.onrender?.();
    };
    if (!__SAFE__) watch(this._reader, draw);
    else try {
      watch(this._reader, draw);
    } catch (error) {
      console.error(error);
    }
    if (!__BUILD__) this.onrender?.();
  }
  update() {
    if (!this._root) return;
    if (!waiting.size) queueMicrotask(flush);
    waiting.add(this);
  }
}
export function define(tag: string, Class: any) {
  if (!globalThis.customElements?.get(tag)) globalThis.customElements?.define(tag, Class);
}
