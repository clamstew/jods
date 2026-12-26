import { plain as json, merge, later, raw } from "./index";

type Options = {
  version?: number;
  migrate?(data: any, version: number): any;
  validate?(data: any): boolean;
  onError?(error: unknown): void;
};
export function persist(state: object, key: string, options: Options = {}) {
  const { version = 0, migrate, validate, onError = (error) => console.error(error) } = options;
  let saved: string | null = null;
  const load = (text: string | null) => {
    if (!text || text === saved) return;
    try {
      let { state: data, version: was } = JSON.parse(text);
      if (was !== version) data = migrate!(data, was);
      if (!data || typeof data !== "object" || (validate && !validate(data))) throw new Error(`"${key}" in localStorage is damaged`);
      merge(raw(state), data);
      saved = text;
    } catch (error) {
      onError(error);
    }
  };
  try {
    load(localStorage.getItem(key));
  } catch (error) {
    onError(error);
  }
  const save = () => {
    const text = JSON.stringify({ state: json(state), version });
    if (text === saved) return;
    try {
      localStorage.setItem(key, text);
      saved = text;
    } catch (error) {
      onError(error);
    }
  };
  const stop = later(state, save);
  const other = (event: StorageEvent) => event.key === key && load(event.newValue);
  addEventListener("storage", other);
  return () => (save(), stop(), removeEventListener("storage", other));
}
