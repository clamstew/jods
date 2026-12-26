// jods/element for stores without proxies: the same class, without the tracking of reads. From src/element/index.ts.
import { drawn, live, plan } from "./state";
import { quiet } from "jods/html";
declare const HAS: { props: boolean; styles: boolean; shadow: boolean; attrs: boolean; list: boolean; signal: boolean };

const hop = Object.hasOwn;
const kebab = (name: string): string => name.replace(/[A-Z]/g, "-$&").toLowerCase();
const prim = (v: any): boolean => /^[snb][tuo]/.test(typeof v); // string, number, boolean
const coerce = (first: any, attr: string | null): any => {
  if (typeof first == "boolean") return attr != null;
  if (attr == null || (typeof first == "number" && attr.trim() == "")) return first;
  if (typeof first == "number") return Number.isNaN(+attr) ? first : +attr;
  return attr;
};
const ready = (ctor: any): void => {
  if (!ctor || ctor === HTMLElement || hop(ctor, "_a")) return;
  ready(Object.getPrototypeOf(ctor));
  const { props, prototype } = ctor, names: any = (ctor._a = {}); // _a: attribute -> prop
  if (props)
    for (const key in props) {
      if (prim(props[key])) names[kebab(key)] = key;
      if (hop(ctor, "props") && !hop(prototype, key))
        Object.defineProperty(prototype, key, {
          get() {
            return (this._v || props)[key];
          },
          set(v) {
            const all = (this._v ||= { ...props });
            if (Object.is(all[key], v)) return;
            all[key] = v;
            (this._p ||= {})[key] = 1; // _p: set in JavaScript
            this.update(1);
          },
        });
    }
};
const sheets = new Map<string, CSSStyleSheet>();
const toSheet = (css: any): CSSStyleSheet => {
  if (typeof css != "string") return css;
  let sheet = sheets.get(css);
  if (!sheet) {
    sheets.set(css, (sheet = new CSSStyleSheet()));
    sheet.replaceSync?.(css);
  }
  return sheet;
};

export class JodsElement extends HTMLElement {
  declare _root: any;
  declare _v: any; // _v: values of the props
  declare _p: any;
  declare _o: any; // _o: draw, and set each property again
  declare _c: any; // _c: ends `this.signal`
  static get observedAttributes(): string[] {
    if (!HAS.props) return [];
    ready(this);
    return Object.keys((this as any)._a);
  }
  static define(tag: string): any {
    define(tag, this);
    return this;
  }
  get signal(): AbortSignal {
    return live.has(this) ? (this._c ||= new AbortController()).signal : AbortSignal.abort();
  }
  get root(): any {
    return this._root || this;
  }
  attributeChangedCallback(name: string, _: any, value: string | null): void {
    const { props, _a } = this.constructor as any, key = _a?.[name];
    if (HAS.props && key) {
      const all = (this._v ||= { ...props }), next = coerce(props[key], value);
      if (Object.is(all[key], next)) return;
      all[key] = next;
    }
    this.update();
  }
  disconnectedCallback(): void {
    live.delete(this);
    const c = this._c;
    this._c = 0;
    try {
      (this as any).ondisconnect?.();
    } finally {
      if (HAS.signal) c?.abort();
    }
  }
  connectedCallback(): void {
    if (live.has(this)) return;
    const me = this as any, ctor = this.constructor as any, { props } = ctor;
    if (HAS.props) {
      ready(ctor);
      if (props) {
        const all = (this._v ||= { ...props });
        for (const key in props) {
          if (!this._p?.[key] && prim(props[key])) all[key] = coerce(props[key], this.getAttribute(kebab(key)) ?? this.getAttribute(key));
          if (!hop(this, key)) continue;
          const v = me[key]; // set before the class was there
          delete me[key];
          me[key] = v;
        }
      }
    }
    if (!this._root) {
      const how = HAS.shadow && ctor.shadow;
      this._root = how ? this.shadowRoot || this.attachShadow(how == 1 ? { mode: "open" } : how) : this;
      if (HAS.styles && how && ctor.styles)
        try {
          this._root.adoptedStyleSheets = [ctor.styles].flat(9).map(toSheet);
        } catch (e) {
          console.error(e);
        }
      me.build?.(this._root);
    }
    live.add(this);
    this._o = 1;
    me.onconnect?.();
    if (live.has(this)) this._paint();
  }
  update(soft?: any): void {
    if (!live.has(this)) return;
    if (!soft || !quiet) this._o = 1;
    plan(this);
  }
  _paint(): void {
    drawn(this);
    const force = this._o;
    this._o = 0;
    try {
      const v = (this as any).render?.(this), show = v?.[Symbol.for("jods.render")];
      if (show) show.call(v, this._root, force);
      else if (v !== undefined && v !== true && (!v || v.nodeType || Array.isArray(v)))
        this._root.replaceChildren(...(HAS.list ? [v].flat(9).filter((x: any) => x != null && typeof x != "boolean") : []));
    } catch (e) {
      console.error(e);
    }
  }
}
export const define = (name: string, ctor: any): void => {
  if (!customElements.get(name)) customElements.define(name, ctor);
};
