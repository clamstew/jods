import { bare, valueAt } from "../core/store/engine";
import { isObj } from "./walk";

const text = JSON.stringify;
const has = (a: any, b: any): boolean => Object.keys(b).every((k) => text(a[k]) == text(b[k]));

/**
 * After `board.current = board.tasks[0]` one object is at two places. Values from elsewhere are written into the objects
 * that are there. So when another task was chosen there, the first task of the list would get its values too.
 *
 * Call this before anything is written. `next` returns all values as they will be. An object that gets different ids at
 * its places stays in the longest list that has it. The other place gets the item that will have that id and those values,
 * so the chosen one is the one in the list again. If there is none, it gets a new object, with the methods, getters and
 * computed values of the old one.
 *
 * With `changes`, those for a place that got an item are taken out: the item gets them where it stays.
 */
export function apart(store: any, next: () => any, changes?: any): void {
  const places = new Map<any, any[][]>(); // where each object is: what it is in, the key, how long that list is. The first one is where it stays
  let more: any; // more: is one of them at two places?

  const find = (o: any, up?: any, key?: any): void => {
    if (!isObj((o = bare(o)))) return;
    const all = places.get(o);
    const here = [up, key, up?.length || 0];
    if (all) {
      more = all.push(here);
      all.sort((a, b) => b[2] - a[2]);
    } else {
      places.set(o, [here]);
      for (const k in o) find(valueAt(o, k), o, k);
    }
  };

  // What is in `from` where `o` is in the store
  const at = (o: any, from: any): any => {
    const [up, key] = places.get(o)![0];
    return up ? at(up, from)?.[key] : from;
  };

  find(store);
  const data = more && next();
  const ids = new Map<any, any[]>(); // the objects, by the id that they will have
  const add = (o: any, id: any): any => id != null && (ids.get(id) || ids.set(id, []).get(id)!).push(o);
  if (more) for (const o of places.keys()) add(o, at(o, data)?.id);

  for (const [o, all] of places)
    for (const here of all.slice(1)) {
      const [up, key] = here;
      const value = at(up, data)?.[key];
      const mine = at(o, data);
      if (!isObj(value) || Array.isArray(o) || (mine && mine.id === value.id)) continue;
      // Methods are not in the data, and computed values sometimes for one of the places only
      const item = ids.get(value.id)?.find((x) => {
        const v = at(x, data);
        return has(v, value) || has(value, v);
      });
      const place = at(up, store);
      let made: any;
      if (item) {
        made = at(item, store);
        delete at(up, changes)?.[key];
      } else if (mine) {
        const parts: any = Object.getOwnPropertyDescriptors(o);
        for (const k in parts) if (isObj(parts[k].value)) parts[k].value = value[k];
        places.set((made = Object.create(Object.getPrototypeOf(o), parts)), [here]);
        add(made, value.id);
      } else {
        all.unshift(here); // where it was before, it is no more
        continue;
      }
      try {
        place[key] = made;
      } catch {
        // frozen, or read-only
      }
    }
}
