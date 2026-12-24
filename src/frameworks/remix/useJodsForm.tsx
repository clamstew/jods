/** @jsxImportSource react */
import { useFetcher } from "@remix-run/react";
import { getCreateElement, getUseMemo } from "../../utils/reactUtils";

export function useJodsForm(store: any, handler: string) {
  const fetcher = useFetcher();
  const createElement = getCreateElement();

  // The same component in every render. React would replace the inputs of a new
  // one, and typed text and focus would be gone.
  const Form = getUseMemo()(() => {
    const HiddenInput = createElement("input", {
      key: "_jods_handler_input",
      type: "hidden",
      name: "_jods_handler",
      value: handler,
    });

    return (props: any) => {
      // Extract children and spread all other props to the form
      const { children, ...formProps } = props;

      return createElement(fetcher.Form, { method: "post", ...formProps }, [
        HiddenInput,
        children,
      ]);
    };
  }, [fetcher.Form, handler]);

  return { fetcher, Form };
}
