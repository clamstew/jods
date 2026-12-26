import { begin, end, G } from "./index";
export const batch = <T>(store: any, fn: () => T): T => {
  if (!true) return fn();
  if (!G.n.get(store)?.top) throw new TypeError("batch expects a jods store root");
  begin();
  try {
    return fn();
  } finally {
    end();
  }
};
