/**
 * A hint in development for an element that shows an old value, because
 * `render()` reads a store with `json()` or `getState()` and does not declare it.
 * An element follows each key that it reads, but not these two (#330).
 * Rules: `./hints.ts`.
 *
 * It speaks only when the page proves it: the store has changed, the element was
 * not drawn for a while, and it still shows what `render()` got then. What it
 * cannot prove, such as a sum or a row that is missing, gets no hint.
 *
 * `src/index.dev.ts` notes the reads in `nd` of the running reader. So this
 * needs both development entries.
 */
import { getCurrentSubscriber, setCurrentSubscriber } from "../core/store/subscriber-bag";

// Not imported from the core: the published `jods/element` would keep the import
const STORE_CTX = /*#__PURE__*/ Symbol.for("jods.sc"); // sc: storeCtx
const STORE_GEN = /*#__PURE__*/ Symbol.for("jods.sg"); // sg: storeGen
const COMPUTED = /*#__PURE__*/ Symbol.for("jods.cv"); // cv: computed

/** One store that the last `render()` of an element read as a whole. */
type Read = {
  el: WeakRef<any>;
  ctx: any;
  /** What `json()` gave. For `getState()` only the strings and numbers at the top. */
  got: any;
  tell: () => void;
  timer?: any;
};

/** Something else may still draw the element, such as a clock or the answer of a server. */
const WAIT = 2_000;
/** Elements for one store. The rows of a long list would all say the same. */
const MOST_ELEMENTS = 100;
/** Values in a store. A larger one gets no hint. */
const MOST_VALUES = 5_000;

const readsOf = new WeakMap<Element, Read[]>();
const readersOf = new WeakMap<object, Set<Read>>(); // by subscriptionContext

const isLeaf = (x: unknown): boolean => typeof x == "string" || typeof x == "number";
const isObject = (x: unknown): boolean => !!x && typeof x == "object";

/** Before `render()`: what the element read before no longer counts, because it is drawn again. */
export function noteReads(el: any): void {
  for (const read of readsOf.get(el) || []) readersOf.get(read.ctx)!.delete(read);
  readsOf.delete(el);
  const reader: any = getCurrentSubscriber();
  if (reader) reader.nd = new Map(); // nd: whole reads of stores that it does not declare
}

/** After `render()`: calls `tell()` later if the element shows old values. */
export function watchReads(el: any, tell: () => void): void {
  const reader: any = getCurrentSubscriber();
  const reads: Map<any, any> | undefined = reader?.nd;
  if (!reads) return;
  reader.nd = 0; // onrender() may read what it wants
  if (!reads.size) return;
  setCurrentSubscriber(null);
  try {
    readsOf.set(el, [...reads].map(([ctx, got]) => watch(el, ctx, got, tell)));
  } catch {
    // A store that cannot be looked at gets no hint
  } finally {
    setCurrentSubscriber(reader);
  }
}

function watch(el: any, ctx: any, got: any, tell: () => void): Read {
  const read: Read = { el: new WeakRef(el), ctx, got, tell };
  if (!got) {
    read.got = {};
    for (const [key, signal] of ctx.signals)
      if (isLeaf(signal[0]())) read.got[key] = signal[0]();
  }
  let readers = readersOf.get(ctx)!;
  if (!readers) {
    readersOf.set(ctx, (readers = new Set()));
    // The core counts here when something in the store has changed
    let gen = ctx[STORE_GEN];
    Object.defineProperty(ctx, STORE_GEN, {
      configurable: true,
      enumerable: true,
      get: () => gen,
      set(value) {
        gen = value;
        for (const read of readers) {
          if (!read.el.deref()?.isConnected) readers.delete(read);
          else if (!read.timer && typeof setTimeout == "function") {
            read.timer = setTimeout(() => {
              read.timer = 0;
              try {
                if (readers.has(read) && showsOld(read)) read.tell();
              } catch {
                // As above
              }
            }, WAIT);
            read.timer?.unref?.(); // Node need not wait for it
          }
        }
      },
    });
  }
  if (readers.size < MOST_ELEMENTS) readers.add(read);
  return read;
}

/** The text of the element itself: not what is hidden, typed, or in another element. */
function* textsOf(parent: Node): Generator<string> {
  for (const node of parent.childNodes as any)
    if ((parent as any).localName == "details" && !(parent as any).open && node.localName != "summary") continue;
    else if (node.nodeType == 3) yield node.data.trim();
    else if (
      node.nodeType == 1 &&
      !/-|^(textarea|select|script|style)$/.test(node.localName) &&
      node.checkVisibility?.() !== false
    )
      yield* textsOf(node);
}

function showsOld({ el: ref, ctx, got }: Read): boolean {
  const el = ref.deref();
  if (!el?.isConnected || document.hidden || el.checkVisibility?.() === false) return false;
  if (el._s?.t) return false; // t: update scheduled
  // It draws itself from time to time
  const source = String(el.constructor);
  if (/\bset(Interval|Timeout)\b/.test(source) && /\bupdate\b/.test(source)) return false;

  let left = MOST_VALUES;
  const skip = new Set<string>(); // keys whose value only json() knows, such as a computed
  const values = new Set<string>(); // every string and number in the store now
  /** The store as it is now, without running a computed or a getter. */
  const copy = (x: any, key: string): any => {
    if (--left < 0 || x?.[STORE_CTX]) throw 0; // too large, or it holds another store
    if (isLeaf(x)) values.add(x + "");
    if (typeof x == "function") return void (x[COMPUTED] && skip.add(key));
    if (!isObject(x)) return x;
    x = x.__raw || x; // __raw: raw nested value
    if (Array.isArray(x)) return x.map((item) => copy(item, key));
    if (![Object.prototype, null].includes(Object.getPrototypeOf(x))) return void skip.add(key); // a Date, a Map
    const to: any = {};
    for (const [k, d] of Object.entries(Object.getOwnPropertyDescriptors(x)) as [string, PropertyDescriptor][])
      if (d.get) skip.add(k);
      else if (d.enumerable) to[k] = copy(d.value, k);
    return to;
  };
  const now: any = {};
  for (const [key, signal] of ctx.signals)
    if (!signal[0].__del) now[key] = copy(signal[0](), key); // __del: deleted tombstone

  const differs = (a: any, b: any): boolean =>
    isObject(a) && isObject(b)
      ? Object.keys({ ...a, ...b }).some((k) => !skip.has(k) && differs(a[k], b[k]))
      : a !== b;

  const texts = new Set(textsOf(el._root)); // _root: render root
  const kept = new Set<any>(Object.values(el)); // copies on purpose: this.draft ??= json(store)
  const names = new Set(String(el.render).match(/[\p{L}\p{N}_$]+/gu));
  /** One of the values it got is in the page, and nowhere in the store any more. */
  const isGone = (x: any, key: string): boolean =>
    !skip.has(key) &&
    !kept.has(x) &&
    (isObject(x)
      ? Object.keys(x).some((k) => isGone(x[k], Array.isArray(x) ? key : k))
      : isLeaf(x) && names.has(key) && texts.has(x + "") && !values.has(x + ""));
  if (isGone(got, "")) return true;

  // The whole store as JSON, such as <pre>${JSON.stringify(store)}</pre>
  for (const text of texts) {
    if (text[0] != "{") continue;
    let shown: any;
    try {
      shown = JSON.parse(text);
    } catch {
      continue;
    }
    const keys = Object.keys(shown);
    if (
      keys.length &&
      keys.every((k) => ctx.signals.has(k)) &&
      !kept.has(got) &&
      !Object.keys(got).some((k) => !skip.has(k) && differs(shown[k], got[k])) &&
      differs(shown, now)
    )
      return true;
  }
  return false;
}
