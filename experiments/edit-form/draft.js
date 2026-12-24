// Idea (b) for #447: a draft that holds only what was changed, per item id.
import { store } from "jods";
export const draft = (item) => {
  const all = store({ of: {} });
  const id = () => String(item()?.id);
  return new Proxy(
    {
      save() {
        const it = item(),
          edits = all.of[id()];
        if (!it) return false; // the item is gone
        Object.assign(it, edits);
        this.cancel();
      },
      cancel() {
        const { [id()]: _, ...rest } = all.of;
        all.of = rest;
      },
    },
    {
      get: (t, k, self) => {
        if (k in t) return t[k].bind(self);
        const edits = all.of[id()];
        return edits && k in edits ? edits[k] : item()?.[k];
      },
      set: (_, k, v) => (
        (all.of = { ...all.of, [id()]: { ...all.of[id()], [k]: v } }),
        true
      ),
    },
  );
};
