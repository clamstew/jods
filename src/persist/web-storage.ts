/**
 * Shared Web Storage helper for `jods/persist/local` and `jods/persist/session`.
 * Serializes with `JSON.stringify(store)` so `computed()` getters drop out
 * without importing `json()`.
 */

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export interface WebPersistOptions<T = any> {
  key?: string;
  debounceMs?: number;
  include?: string[];
  exclude?: string[];
  version?: string | number;
  migrate?: (stored: any) => any;
}

const noop = (): void => {};

function isPlainObject(value: unknown): value is Record<string, any> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function skipKey(key: string): boolean {
  return (
    key === "version" ||
    key === "__proto__" ||
    key === "constructor" ||
    key === "prototype"
  );
}

function allowKey(
  key: string,
  include?: string[],
  exclude?: string[]
): boolean {
  if (skipKey(key)) return false;
  if (include && include.indexOf(key) < 0) return false;
  if (exclude && exclude.indexOf(key) >= 0) return false;
  return true;
}

export function persistWebStorage<T extends object>(
  kind: "localStorage" | "sessionStorage", // kind: Web Storage global name
  store: T,
  keyOrOptions?: string | WebPersistOptions<T>,
  maybeOptions?: WebPersistOptions<T>
): () => void {
  const options: WebPersistOptions<T> =
    typeof keyOrOptions === "string" ? maybeOptions || {} : keyOrOptions || {};
  const key =
    typeof keyOrOptions === "string"
      ? keyOrOptions
      : options.key || "jods";

  let storage: Storage | undefined;
  try {
    storage = (globalThis as any)[kind]; // storage: localStorage or sessionStorage
  } catch {
    return noop;
  }
  if (!storage) return noop;

  const include = options.include; // include: top-level allow list
  const exclude = options.exclude; // exclude: top-level deny list
  const version = options.version; // version: schema version

  try {
    const raw = storage.getItem(key); // raw: stored JSON string
    if (raw) {
      let data: any = JSON.parse(raw); // data: parsed snapshot
      if (isPlainObject(data)) {
        if (version != null && data.version !== version) {
          data = options.migrate ? options.migrate(data) : null;
        }
        if (isPlainObject(data)) {
          for (const prop in data) {
            if (
              !Object.prototype.hasOwnProperty.call(data, prop) ||
              !allowKey(prop, include, exclude)
            ) {
              continue;
            }
            try {
              (store as any)[prop] = data[prop];
            } catch {
              /* skip read-only computed() keys */
            }
          }
        }
      }
    }
  } catch {
    /* ignore missing, blocked, or corrupt storage */
  }

  const save = (): void => {
    try {
      const snap = JSON.parse(JSON.stringify(store)) as Record<string, any>; // snap: JSON snapshot
      if (include || exclude) {
        for (const prop of Object.keys(snap)) {
          if (!allowKey(prop, include, exclude)) delete snap[prop];
        }
      } else {
        for (const prop of Object.keys(snap)) {
          if (skipKey(prop)) delete snap[prop];
        }
      }
      if (version != null) snap.version = version;
      storage!.setItem(key, JSON.stringify(snap));
    } catch {
      /* quota / serialization errors */
    }
  };

  let timer: ReturnType<typeof setTimeout> | 0 = 0; // timer: pending debounce handle
  const debounceMs = options.debounceMs ?? 100; // debounceMs: save delay
  const unsubscribe = (
    store as T & {
      subscribe: (
        fn: () => void,
        options?: { skipInitialCall?: boolean }
      ) => () => void;
    }
  ).subscribe(
    () => {
      if (!debounceMs) {
        save();
        return;
      }
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = 0;
        save();
      }, debounceMs);
    },
    { skipInitialCall: true }
  );

  return () => {
    unsubscribe();
    if (timer) {
      clearTimeout(timer);
      timer = 0;
      save();
    }
  };
}
