/** lit-html with the comforts of HTML first: fields with `bind`, and a page that is drawn after each event. */
import { html as lit, noChange, render } from "lit-html";
import { Directive, directive, type ElementPart } from "lit-html/directive.js";
import { repeat } from "lit-html/directives/repeat.js";

const hooks = new Set<() => void>();
let view: () => unknown;
let waits = false;

export function draw() {
  if (waits) return;
  waits = true;
  queueMicrotask(flush);
}

function flush() {
  waits = false;
  for (const hook of hooks) hook();
  const focus = document.activeElement as HTMLElement | null;
  render(view(), document.querySelector<HTMLElement>("#app")!);
  if (focus !== document.activeElement && focus?.isConnected) focus.focus();
}

export const beforeDraw = (hook: () => void) => void hooks.add(hook);

export function page(what: () => unknown) {
  view = what;
  flush();
  addEventListener("pagehide", flush);
}

export const nothing = null;
export const each = <T extends { id: string }>(items: T[], one: (item: T) => unknown) =>
  repeat(items, (item) => item.id, one);

/** lit-html, where each function in a template draws the page after it ran. */
export const html = (strings: TemplateStringsArray, ...values: unknown[]) =>
  lit(strings, ...values.map((value) => (typeof value === "function" ? drawAfter(value) : value)));
const drawAfter = (fn: Function) =>
  function (this: unknown, event: Event) {
    if (event.type === "submit") event.preventDefault();
    draw();
    const result = fn.call(this, event);
    if (typeof result?.finally === "function") result.finally(draw);
  };

class Bind extends Directive {
  field?: HTMLInputElement;
  target?: any;
  key = "";
  last: unknown;
  render(_target: object, _key: string, _event: string) {
    return noChange;
  }
  override update(part: ElementPart, [target, key, event]: [any, string, string]) {
    const { field } = this;
    this.target = target;
    this.key = key;
    if (!field) {
      const el = (this.field = part.element as HTMLInputElement);
      el.addEventListener(
        event,
        () => ((this.target[this.key] = this.last = read(el)), draw()),
        true
      );
      el.addEventListener("blur", () => write(el, this.last));
    }
    const value = target[key];
    if (value !== this.last || !field) {
      if (this.field !== document.activeElement || read(this.field!) === this.last)
        write(this.field!, value);
      this.last = value;
    }
    return noChange;
  }
}
const bound = directive(Bind);
export const bind = <T extends object>(target: T, key: keyof T & string) =>
  bound(target, key, "input");
bind.lazy = <T extends object>(target: T, key: keyof T & string) => bound(target, key, "change");

const read = (field: HTMLInputElement) =>
  field.type === "checkbox"
    ? field.checked
    : field.type === "number"
      ? field.value
        ? field.valueAsNumber
        : null
      : field.value;
function write(field: HTMLInputElement, value: any) {
  if (field.type === "checkbox") field.checked = value;
  else if (field.value !== (value = String(value ?? ""))) field.value = value;
}
