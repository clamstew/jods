import { computed, isComputed, json, store, type StoreState } from "../index";

/**
 * A server handles many users in one process, so state kept in a module
 * leaks between them. There is no portable way to find "the current request"
 * (AsyncLocalStorage is not in every runtime), so on the server the shared
 * store does not exist: loaders and actions get their own state, components
 * read the loader data of the request, and anything else throws.
 */
export const isServer = (): boolean => typeof document === "undefined";

// Accessors and class instances are kept as they are
export function copy(value: any, seen = new Map()): any {
  const isFn: boolean = isComputed(value);
  if (!isFn && (!value || typeof value !== "object")) return value;
  if (seen.has(value)) return seen.get(value);
  const add = (out: any) => (seen.set(value, out), out);
  // A computed value remembers the last store that read it, so each copy
  // needs its own
  if (isFn) return add((value as any).fn ? computed((value as any).fn) : value);
  if (value instanceof Date) return add(new Date(value));
  if (value instanceof Map) {
    const out = add(new Map());
    value.forEach((v, k) => out.set(copy(k, seen), copy(v, seen)));
    return out;
  }
  if (value instanceof Set) {
    const out = add(new Set());
    value.forEach((v) => out.add(copy(v, seen)));
    return out;
  }
  const proto = Object.getPrototypeOf(value);
  const isArray = Array.isArray(value);
  if (!isArray && proto && proto !== Object.prototype) return value;
  const out = add(isArray ? [] : Object.create(proto));
  const fields: any = Object.getOwnPropertyDescriptors(value);
  for (const key of Reflect.ownKeys(fields) as string[]) {
    if ("value" in fields[key])
      fields[key].value = copy(fields[key].value, seen);
  }
  return Object.defineProperties(out, fields);
}

/** A new store. `defaults` is copied, because nested writes change it in place. */
export const freshStore = <T extends StoreState>(defaults: T) =>
  store<T>(copy(defaults ?? {}));

// The stand-ins made by serverStore(), and the errors they throw
const shared = new WeakMap<object, () => never>();
const errors = new WeakSet<object>();

/** Stands in for the shared store on the server. Any use of it throws. */
export function serverStore<T extends StoreState>(name: string) {
  const fail = (): never => {
    const error = new Error(
      `jods: ${name} is shared by all requests, so it can't be used on the server. ` +
        "In a loader or action, use the value it returns. In a component, use the loader data " +
        "(useJods() and useJodsStore() do this for a defineStore() store)."
    );
    errors.add(error);
    throw error;
  };
  const proxy = new Proxy({} as ReturnType<typeof store<T>>, {
    get: fail,
    set: fail,
    has: fail,
    ownKeys: fail,
    deleteProperty: fail,
    defineProperty: fail,
    getOwnPropertyDescriptor: fail,
  });
  shared.set(proxy, fail);
  return proxy;
}

/** Throws if `value` is a shared store and this is the server. */
export const assertNotShared = (value: any): void => shared.get(value)?.();

/** For a `catch` that only logs: this error must still reach the caller. */
export function rethrowShared(error: any): void {
  if (errors.has(error)) throw error;
}

/**
 * Marks loader data as the state of the store called `name`. An app may return
 * other data under the same key. It is a string key because Remix sends loader
 * data through JSON before it renders.
 */
export const ownKey = (name: string): string => `__jods:${name}`;

/**
 * What a component renders for a defineStore() store on the server: the state
 * its loader returned for this request, or the defaults. Undefined in the
 * browser.
 */
export function serverState(wrapper: any, getMatches: () => any[]): any {
  if (!isServer() || typeof wrapper?.loader !== "function") return undefined;
  const { name, defaults } = wrapper;
  let matches: any[] = [];
  try {
    matches = getMatches();
  } catch {
    // Rendered outside a data router, so there is no loader data
  }
  // The deepest route wins. withJods() nests stores under `__jods`.
  for (const match of [...matches].reverse()) {
    const data = match?.loaderData ?? match?.data;
    const state = data?.__jods?.[name] ?? (data?.[ownKey(name)] && data[name]);
    if (state && typeof state === "object") return state;
  }
  return json(freshStore(defaults));
}

/**
 * useJods() returns the wrapper's fields next to the state. On the server its
 * `store` is the state of this request, so that reading it works. Writes throw.
 */
export const enhance = (wrapper: any, state: any): any => ({
  ...wrapper,
  ...(isServer() && wrapper?.store && { store: state }),
  ...state,
});
