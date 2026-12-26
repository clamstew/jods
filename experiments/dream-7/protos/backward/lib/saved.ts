import { isObject, merge, now, raw, state, watchers } from "./state";

const examples = new WeakMap<object, any>();

/** An empty list. The example says how its items look, for TypeScript and for checking saved data. */
export function listOf<T>(example: T): T[] {
  const list: T[] = [];
  examples.set(list, example);
  return list;
}

let damaged = false;
/** `value` if it looks like `like`, with new fields filled in. Items that do not fit are left out. */
function fit(like: any, value: any): any {
  if (Array.isArray(like) && Array.isArray(value)) {
    if (!examples.has(like)) throw new Error("saved(): use listOf({ … }) for a list, so that saved items can be checked");
    return value.map((item) => fit(examples.get(like), item)).filter((item) => item !== undefined);
  }
  if (isObject(like) && isObject(value)) {
    value = { ...value };
    for (const key in like) {
      value[key] = key in value ? fit(like[key], value[key]) : structuredClone(like[key]);
      if (value[key] === undefined) return;
    }
    return value;
  }
  if (typeof like === typeof value && !Array.isArray(like) && !Array.isArray(value)) return value;
  if (like === null && typeof value !== "object") return value;
  damaged = true;
}

/**
 * State that stays in localStorage and follows the other tabs.
 * What is damaged is left out. A copy of it stays under `<key>:damaged`.
 */
export function saved<T extends object>(key: string, initial: T): T {
  fit(initial, initial);
  const load = (json: string): T | undefined => {
    damaged = false;
    let value;
    try {
      value = fit(initial, JSON.parse(json));
    } catch {
      damaged = true;
    }
    return value;
  };

  let last: string | undefined; // what is in localStorage, as far as this tab knows
  let data = initial;
  try {
    const json = localStorage.getItem(key);
    if (json !== null) {
      data = load(json) ?? initial;
      if (damaged) localStorage.setItem(key + ":damaged", json);
      else last = json;
    }
  } catch (error) {
    console.warn(error);
  }

  const result = state(data);
  last ??= JSON.stringify(data);

  watchers.add(() => {
    const json = JSON.stringify(raw(result));
    if (json === last) return;
    try {
      localStorage.setItem(key, json);
      last = json;
    } catch (error) {
      console.warn(`${key} is not saved:`, error); // full or blocked: the next change tries again
    }
  });
  addEventListener("storage", (event) => {
    const theirs = event.key === key && event.newValue !== null && load(event.newValue);
    if (!theirs || damaged) return;
    now.step = null;
    merge(result, JSON.parse(last!), theirs);
    last = event.newValue!;
  });
  return result;
}
