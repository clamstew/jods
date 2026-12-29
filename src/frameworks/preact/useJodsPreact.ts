import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { Store, StoreState } from "../../core/store";
import { follower, track, view } from "../track";

/**
 * Preact hook for a Jods store. Reads are tracked the same way core tracks
 * them: the component re-renders only when a value it read has changed.
 * The read list from a render is kept only after that render commits.
 */
export function useJods<T extends StoreState>(store: T & Store<T>): T & Store<T> {
  const ref = useRef<any>(null);
  const me = ref.current?.store === store ? ref.current.me : (ref.current = { store, me: follower(store) }).me;
  const [, draw] = useState(0);
  const now = view();
  useLayoutEffect(() => me.take(now));
  useLayoutEffect(() => me.start(() => (draw((n: number) => n + 1), 1)), [store]);
  return track(store, now) as T & Store<T>;
}
