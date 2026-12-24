import { useFetcher } from "react-router";
import { useFetcherForm } from "../fetcherForm";

/**
 * Builds a React Router fetcher Form wired to a defineStore handler.
 *
 * Sets both `_jods_handler` (consumed by `defineStore.action`) and
 * `__jods_action` (consumed by `useJodsFetchers` / `useJodsTransition`) so
 * optimistic UI helpers see the same submissions.
 */
export function useJodsForm(store: any, handler: string) {
  const fetcher = useFetcher();
  const Form = useFetcherForm(fetcher, store?.name, {
    _jods_handler: handler,
    __jods_action: store?.name ? `${store.name}.${handler}` : handler,
  });

  return { fetcher, Form };
}
