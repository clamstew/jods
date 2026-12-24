/** @jsxImportSource react */
import { useFetcher } from "react-router";
import { getCreateElement } from "../../utils/reactUtils";

/**
 * Builds a React Router fetcher Form wired to a defineStore handler.
 *
 * Sets both `_jods_handler` (consumed by `defineStore.action`) and
 * `__jods_action` (consumed by `useJodsFetchers` / `useJodsTransition`) so
 * optimistic UI helpers see the same submissions.
 */
export function useJodsForm(store: any, handler: string) {
  const fetcher = useFetcher();
  const createElement = getCreateElement();
  const actionId = store?.name ? `${store.name}.${handler}` : handler;

  const HandlerInput = createElement("input", {
    key: "_jods_handler_input",
    type: "hidden",
    name: "_jods_handler",
    value: handler,
  });

  const ActionIdInput = createElement("input", {
    key: "__jods_action_input",
    type: "hidden",
    name: "__jods_action",
    value: actionId,
  });

  const FormWrapper = (props: any) => {
    const { children, ...formProps } = props;

    return createElement(fetcher.Form, { method: "post", ...formProps }, [
      HandlerInput,
      ActionIdInput,
      children,
    ]);
  };

  return {
    fetcher,
    Form: FormWrapper,
  };
}
