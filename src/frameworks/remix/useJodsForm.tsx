import { useFetcher } from "@remix-run/react";
import { useFetcherForm } from "../fetcherForm";

export function useJodsForm(store: any, handler: string) {
  const fetcher = useFetcher();
  const Form = useFetcherForm(fetcher, store?.name, { _jods_handler: handler });

  return { fetcher, Form };
}
