// The strongest argument against this idea, tested: the same apps, not one line changed, drawn by Preact.
// State, saving, undo and requests are the files of ../lib. Only what draws is Preact, with `bind` as a small addition.
import { options, render } from "preact";
import { flush, now, pages, pure, read, state } from "../lib/state";

export { move, redraw, remove, state } from "../lib/state";
export { listOf, saved } from "../lib/saved";
export { history } from "../lib/history";
export { action, fetchJson, HttpError, query } from "../lib/requests";
export { checks } from "../lib/checks";

const visits = new WeakMap<EventTarget, object>();
const both = (first: (event: any) => void, second?: (event: any) => void) => (event: any) => (first(event), second?.(event));

const find = (get: () => any) => {
  read.count = 0;
  const value = get();
  if (read.count !== 1 || (value !== read.value && read.value != null))
    throw new Error("bind needs a function that reads one property of a state: bind={() => item.name}");
  return value;
};

const before = options.vnode;
options.vnode = (node) => {
  const props = node.props as any;
  if (typeof node.type === "string") {
    if (props.onSubmit) props.onSubmit = both((event) => event.preventDefault(), props.onSubmit);
    if (props.onFocusout) props.onfocusout = props.onFocusout;
    if (props.bind) {
      const { bind, type } = props;
      delete props.bind;
      const value = find(bind);
      const isNumber = type === "number" || type === "range";
      if (type === "checkbox") props.checked = value;
      else if (type === "radio") props.checked = props.value === value;
      else props.value = value ?? "";
      props.onInput = both(({ currentTarget: field }) => {
        find(bind);
        const { from, key } = read;
        if (!visits.has(field)) visits.set(field, {});
        now.step = visits.get(field);
        const number = field.valueAsNumber;
        (state(from) as any)[key] = type === "checkbox" ? field.checked : !isNumber ? field.value : Number.isNaN(number) ? null : number;
      }, props.onInput);
      const leave = (event: any) => visits.delete(event.currentTarget);
      props.onBlur = both(leave, props.onBlur);
      props.onChange = both(leave, props.onChange);
    }
  }
  before?.(node);
};

export function mount(where: string | Element, view: () => any) {
  const root = typeof where === "string" ? document.querySelector(where) : where;
  if (!root) throw new Error(`mount: there is no ${where} in the page`);
  const draw = () => {
    const active = document.activeElement as HTMLElement | null;
    render(pure(view), root);
    if (active !== document.activeElement && active?.isConnected) active.focus({ preventScroll: true });
  };
  root.textContent = "";
  draw();
  pages.add(draw);
}

export function focus(selector: string) {
  flush();
  const element = document.querySelector<HTMLElement>(selector);
  if (!element) throw new Error(`focus: there is no ${selector} in the page`);
  element.focus();
}
