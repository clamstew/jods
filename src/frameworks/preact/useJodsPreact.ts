import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { Store, StoreState } from "../../core/store";
import { onUpdate } from "../../life-cycle/on-update";
import { changed, K, track, type TrackBox } from "../track";

/**
 * Preact hook for a Jods store. Reads are tracked the same way core tracks
 * them: the component re-renders only when a value it read has changed.
 * The read list from a render is kept only after that render commits.
 */
export function useJods<T extends StoreState>(store: T & Store<T>): T & Store<T> {
  const ref = useRef<any>(null);
  const box = ref.current || (ref.current = { l: [] });
  const [, bump] = useState(0);
  const live: TrackBox = { l: [], on: 1 };

  useLayoutEffect(() => {
    live.on = 0;
    box.l = live.l;
    box.off?.();
    let first = 1;
    box.off = onUpdate(store, () => {
      const seen = box.l;
      const stale = changed(seen);
      if (seen.sy) void (store as any)[K]; // sy: keep subscribe from following the whole store
      if (first) {
        first = 0;
        if (stale) bump((n: number) => n + 1);
        return;
      }
      bump((n: number) => n + 1);
    });
    return () => box.off?.();
  });

  return track(store, live) as T & Store<T>;
}
