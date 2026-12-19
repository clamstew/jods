import {
  withSubscriberBag,
  runWithSubscriberBag,
} from "../core/store/subscriber-bag";

export type JodsStoreLike = {
  subscribe(fn: (...args: unknown[]) => void): () => void;
};


export class JodsElement extends HTMLElement {
  declare store?: JodsStoreLike;
  declare stores?: JodsStoreLike[];
  declare _subs?: any;
  declare _s?: any;
  declare _queued?: any;
  declare _root?: ParentNode;
  declare _n?: number;
  build?(root: ParentNode): void;
  onconnect?(): void;
  ondisconnect?(): void;
  render?(): unknown;
  _q(): void {
    for (const u of this._s || []) u();
    this._s = this._subs = null;
    this._n = 0;
  }
  attributeChangedCallback(): void {
    this.update();
  }
  disconnectedCallback(): void {
    this._q();
    this.ondisconnect?.();
  }
  get root(): ParentNode {
    return this._root || this;
  }
  connectedCallback(): void {
    if (this._s) return;
    let first = !this._root;
    if (first) {
      const o = (this.constructor as any).shadow;
      this._root = o
        ? this.shadowRoot || this.attachShadow(o == 1 ? { mode: "open" } : o)
        : this;
      this.build?.(this.root);
    }
    this.onconnect?.();
    const ss = this.stores || ([].concat as any)(this.store || []);
    const s = (this._s = []) as any;
    s.n = first;
    try {
      s.c = withSubscriberBag(() => {
        for (const x of ss) {
          const u = (x as any).subscribe(() => {
            if (!s.c) s.n = 0;
            else if (s.s) s.o = 1;
            else {
              s.n = 0;
              this.update();
            }
          }, { j: 1 });
          if (this._s === s) s.push(u);
          else u();
        }
      });
    } catch (e) {
      this._paint();
      this._q();
      throw e;
    }
    this._paint();
  }
  update(): void {
    const s = this._subs;
    if (!s || s.t) return;
    s.t = 1;
    queueMicrotask(() => {
      if (!s.t || this._subs !== s) return;
      s.t = 0;
      this._paint();
    });
  }
  _paint(): void | number {
    const s: any = this._s || [];
    if ((this._n = -~this._n!) > 8) {
      if (process.env.NODE_ENV !== "production")
        console.warn("[jods/element] render spin cap");
      return (this._n = 0);
    }
    const hold = s.n, q0 = this._queued;
    runWithSubscriberBag(s.c || [], () => {
      s.n = s.o = !(s.s = 1);
      try {
        const v: any = this.render?.();
        v?.[Symbol.for("jods.render")]?.bind?.(v)?.(this.root);
      } catch (e) {
        console.error(e);
      }
      s.s = 0;
    });
    if (this._s === s) this._subs = s;
    if (s.o && !hold) {
      s.n = 1;
      this.update();
    } else if (!(s.t || (!q0 && this._queued))) this._n = 0;
  }
}

export function define(name: string, ctor: CustomElementConstructor): void {
  if (!customElements.get(name)) customElements.define(name, ctor);
}
