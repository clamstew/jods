import { flush, store, type Store } from "../../index";
import { persist } from "../../live";

/** A device: what is on it stays, and every tab has a storage object of its own for it, as in a browser. limit: so many characters fit. */
export const device = (limit = Infinity) => {
  const data = new Map<string, string>(), tabs: any[] = [];
  const size = () => [...data].reduce((n, [k, v]) => n + k.length + v.length, 0);
  const tab = () => {
    const news: [string | null, string | null][] = [], tell = (k: string | null, v: string | null) => tabs.forEach((t) => t.news !== news && t.news.push([k, v]));
    const storage: any = {
      get length() { return data.size; },
      key: (i: number) => [...data.keys()][i] ?? null,
      getItem: (k: string) => data.get(k) ?? null,
      setItem(k: string, v: string) {
        if (size() - (data.get(k)?.length || 0) + k.length + v.length > d.limit) throw new Error("The quota has been exceeded");
        data.set(k, v);
        tell(k, v);
      },
      removeItem(k: string) { if (data.delete(k)) tell(k, null); },
      clear() { data.clear(); tell(null, null); },
    };
    /** The other tabs have written something: this one hears of it now. */
    const hear = () => {
      for (const [key, newValue] of news.splice(0)) {
        const e = new StorageEvent("storage", { key, newValue });
        Object.defineProperty(e, "storageArea", { value: storage });
        window.dispatchEvent(e);
      }
      flush();
    };
    const t = { news, storage, hear, back: () => { window.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: true })); flush(); } };
    tabs.push(t);
    return t;
  };
  const d = { data, tab, size, limit, text: () => [...data.values()].join("\n"), hear: () => { while (tabs.some((t) => t.news.length)) tabs.forEach((t) => t.hear()); } };
  return d;
};
/** Opens an app in a tab: a store that is saved, with `jods/live` or with `save`. */
export const open = <T extends object>(d: ReturnType<typeof device>, start: T, key = "app", save: (store: Store<any>, key: string, storage?: Storage) => (() => void) & { readonly open: boolean } = persist) => {
  const t = d.tab(), s: any = store(start), stop = save(s, key, t.storage);
  opened.push(stop);
  return { ...t, s, stop };
};
const opened: (() => void)[] = [];
/** These end after the test: see closeAll(). */
export const later = (...stops: (() => void)[]): void => void opened.push(...stops);
/** For afterEach(). */
export const closeAll = (): void => opened.splice(0).forEach((stop) => stop());
