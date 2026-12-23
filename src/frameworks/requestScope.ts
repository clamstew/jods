import { store, json, type StoreState } from "../index";

/**
 * A server handles many users in one process, so state kept in a module
 * leaks between them. There is no portable way to find "the current request"
 * (AsyncLocalStorage is not in every runtime), so on the server the shared
 * store does not exist: loaders and actions get their own state, components
 * read the loader data of the request, and anything else throws.
 */
export const isServer = (): boolean => typeof document === "undefined";

// Computed values, accessors and class instances are kept as they are
function copy(value: any, seen = new Map()): any {
  if (!value || typeof value !== "object") return value;
  if (seen.has(value)) return seen.get(value);
  if (value instanceof Date || value instanceof Map || value instanceof Set)
    return structuredClone(value);
  const proto = Object.getPrototypeOf(value);
  const isArray = Array.isArray(value);
  if (!isArray && proto && proto !== Object.prototype) return value;
  const out: any = isArray ? [] : Object.create(proto);
  seen.set(value, out);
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

/** Stands in for the shared store on the server. Any use of it throws. */
export function serverStore<T extends StoreState>(name: string) {
  const fail = (): never => {
    throw new Error(
      `jods: ${name} is shared by all requests, so it can't be used on the server. ` +
        "In a loader or action, use the value it returns. In a component, use the loader data " +
        "(useJods() and useJodsStore() do this for a defineStore() store)."
    );
  };
  return new Proxy({} as ReturnType<typeof store<T>>, {
    get: fail,
    set: fail,
    has: fail,
    ownKeys: fail,
    deleteProperty: fail,
    defineProperty: fail,
    getOwnPropertyDescriptor: fail,
  });
}

/**
 * What a component renders for a defineStore() store on the server: the loader
 * data of this request, or the defaults. Undefined in the browser.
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
  const data = matches.map((m) => m?.loaderData ?? m?.data).reverse();
  const found =
    data.find((d) => d?.__jods?.[name])?.__jods ?? data.find((d) => d?.[name]);
  return { ...json(freshStore(defaults)), ...found?.[name] };
}
