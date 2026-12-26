// Round 2: written after expenses and camp had shown that messages at fields were the plumbing that is left.
import { flush, state } from "./state";

type Problems = Record<string, string | false | null | undefined>;
const nameOf = (event: Event) => (event.target as HTMLInputElement).name;

/**
 * Messages at the fields of a form. `find` gives the problem of each field by the `name` of the field,
 * in the order of the page. Without a problem it is "" or left out.
 *
 *     <form onInput={messages.typed} onFocusout={messages.left} onSubmit={…}>
 */
export function checks(find: () => Problems) {
  const messages = state({
    /** Fields whose problem is shown. */
    shown: {} as Record<string, boolean>,
    /** Texts of your own, such as from the server. They stay until the field is changed. */
    refused: {} as Record<string, string>,
    of: (name: string) => messages.refused[name] ?? ((messages.shown[name] && find()[name]) || undefined),
    /** A message goes when its field is right. */
    typed(event: Event) {
      const name = nameOf(event);
      delete messages.refused[name];
      if (!find()[name]) delete messages.shown[name];
    },
    /** A field that is left with a problem shows it. */
    left(event: Event) {
      if (find()[nameOf(event)]) messages.shown[nameOf(event)] = true;
    },
    /** Shows all problems, and puts the focus on the first. True if there is none. */
    areRight() {
      const problems: Problems = { ...find(), ...messages.refused };
      const wrong = Object.keys(problems).filter((name) => problems[name]);
      for (const name of wrong) messages.shown[name] = true;
      flush();
      if (wrong.length) {
        const field = document.querySelector<HTMLElement>(`[name="${wrong[0]}"]`);
        if (!field) throw new Error(`checks: "${wrong[0]}" is wrong, but there is no field with this name: ${problems[wrong[0]]}`);
        field.focus();
      }
      return !wrong.length;
    },
  });
  return messages;
}
