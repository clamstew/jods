import { JodsElement } from "jods/element";

type View<Props> = (element: Props & JodsElement) => unknown;

/** Makes a component from one function: `define("my-tag", () => html`...`)`. */
export function define(tag: string, view: View<object>): void;
export function define<Props extends object>(tag: string, props: Props, view: View<Props>): void;
export function define(tag: string, ...rest: unknown[]) {
  const view = rest.pop() as View<object>;
  class Short extends JodsElement {
    static props = (rest[0] ?? {}) as Record<string, unknown>;
    render(element: object) {
      return view(element as JodsElement) as ReturnType<NonNullable<JodsElement["render"]>>;
    }
  }
  Short.define(tag);
}
