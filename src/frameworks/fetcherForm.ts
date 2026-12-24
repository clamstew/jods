import {
  getCreateElement,
  getUseEffect,
  getUseMemo,
  getUseRef,
  getUseState,
} from "../utils/reactUtils";

/** One <Form> on the page. A page can show the same one several times, in rows. */
type Shown = { typed?: boolean; restart: () => void };

/** Is there an error in an `error` or `errors` field? `{ email: [] }` has none. */
const filled = (value: any): boolean =>
  value && typeof value === "object" && !(value instanceof Error)
    ? Object.values(value).some(filled)
    : !!value;
const failed = (data: any) => filled(data?.error) || filled(data?.errors);

/**
 * The form of a fetcher. It is the same component in every render: React would
 * replace the inputs of a new one, and typed text and focus would be gone.
 * After a send that worked it starts again with fresh inputs.
 */
export function useFetcherForm(
  fetcher: any,
  storeName: string | undefined,
  hidden: Record<string, string>,
) {
  const createElement = getCreateElement();
  const useEffect = getUseEffect();
  const useRef = getUseRef();

  const { formMethod, formData, data } = fetcher;
  const page = useRef({
    shown: new Set<Shown>(),
    sending: false,
    // Did a <Form> send it, and not a call of fetcher.submit()?
    byForm: false,
    formData: undefined as any,
    data: undefined as any,
  }).current;

  useEffect(() => {
    // Set from the send until the loaders are done too
    if (formMethod) {
      if (!page.sending || page.formData !== formData) {
        // fetcher.submit() does not say which form it sent, so it sent them all
        if (!page.byForm) page.shown.forEach((form) => (form.typed = false));
        page.byForm = false;
        page.formData = formData;
      }
      page.sending = true;
      return;
    }
    // After a redirect, `data` is still the answer to an earlier send
    const answer = data === page.data ? undefined : data;
    if (page.sending && !failed(answer) && !failed(answer?.[storeName!])) {
      page.shown.forEach((form) => form.typed || form.restart());
    }
    page.sending = page.byForm = false;
    page.formData = undefined;
    page.data = data;
  }, [formMethod, formData, data]);

  return getUseMemo()(() => {
    const inputs = Object.entries(hidden).map(([name, value]) =>
      createElement("input", { key: name, type: "hidden", name, value }),
    );

    return ({ children, onInput, onSubmit, ...props }: any) => {
      const [key, setKey] = getUseState()(0);
      const form = useRef<Shown>({
        restart: () => setKey((n) => n + 1),
      }).current;

      useEffect(() => {
        page.shown.add(form);
        return () => void page.shown.delete(form);
      }, []);

      return createElement(
        fetcher.Form,
        {
          method: "post",
          ...props,
          key,
          // What people type while it is being sent stays
          onInput: (event: any) => {
            form.typed = true;
            onInput?.(event);
          },
          onSubmit: (event: any) => {
            onSubmit?.(event);
            if (event.defaultPrevented) return;
            form.typed = false;
            page.sending = page.byForm = true;
          },
        },
        [...inputs, children],
      );
    };
  }, [fetcher.Form, ...Object.values(hidden)]);
}
