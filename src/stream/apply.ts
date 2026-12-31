import { Store, StoreState } from "../core/store";
import { debug } from "../utils/debug";
import { StreamInto } from "./types";

/**
 * Resolve a dotted path or key array to `{ parent, key }` on `root`.
 */
function resolvePath(
  root: any,
  path: string | string[]
): { parent: any; key: string } {
  const keys = typeof path === "string" ? path.split(".").filter(Boolean) : path;
  if (keys.length === 0) {
    throw new Error('jods.stream: `into` path must not be empty');
  }

  let parent: any = root;
  for (let i = 0; i < keys.length - 1; i++) {
    const key = keys[i];
    if (parent == null || typeof parent !== "object") {
      throw new Error(
        `jods.stream: cannot resolve into path "${keys.join(".")}" at "${key}"`
      );
    }
    parent = parent[key];
  }

  if (parent == null || typeof parent !== "object") {
    throw new Error(
      `jods.stream: cannot apply into "${keys.join(".")}": parent is not an object`
    );
  }

  return { parent, key: keys[keys.length - 1] };
}

/**
 * Shallow-merge a plain event object onto the store (default apply path).
 */
export function shallowMerge<T extends StoreState>(
  store: T & Partial<Store<T>>,
  event: any
): void {
  if (event == null || typeof event !== "object" || Array.isArray(event)) {
    debug.log(
      "stream",
      "Skipping shallow-merge of non-object event; provide `into` or an apply handler"
    );
    return;
  }
  for (const key of Object.keys(event)) {
    if (key !== "__proto__") (store as any)[key] = event[key]; // it would change what the store inherits, and nobody would hear of it
  }
}

/**
 * Apply one event to the store using `into` (path / handler) or a shallow merge.
 */
export function applyEvent<T extends StoreState>(
  store: T & Partial<Store<T>>,
  event: any,
  into?: StreamInto<T>
): void {
  if (typeof into === "function") {
    into(event, store);
    return;
  }

  if (into !== undefined) {
    const { parent, key } = resolvePath(store, into);
    const target = parent[key];
    if (Array.isArray(target)) {
      target.push(event);
    } else {
      parent[key] = event;
    }
    return;
  }

  shallowMerge(store, event);
}
