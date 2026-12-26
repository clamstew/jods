// The shortest source that is legal JavaScript and runs without a build. On top of jods 5, to try it out: `let` as state, `::value` for both ways.
import { JodsElement } from "jods/element";
import { html as plain } from "jods/html";
const all = new Set<any>(), made = new WeakMap<any, any>();
/** Draws all components. Only needed after await and in timers: after a handler of a template it happens by itself. */
export const draw = () => all.forEach((el) => el.update());
export function component(tag: string, view: (this: any, props: any) => any, props = {}) {
  customElements.define(tag, class extends JodsElement {
    static props = props;
    onconnect() { all.add(this); this.signal.addEventListener("abort", () => all.delete(this)); }
    render(p: any) { return view.call(this, p); }
  });
}
/** ::value=${[form, "name"]} is .value=${form.name} @input=${...}. */
export function html(strings: TemplateStringsArray, ...values: any[]) {
  let m = made.get(strings);
  if (!m) {
    const s = [...strings] as any, two = new Map<number, string>();
    for (let i = values.length; i--; ) s[i] = s[i].replace(/::(\w+)=$/, (_: any, name: string) => (two.set(i, name), s.splice(i + 1, 0, ` @${name === "checked" ? "change" : "input"}=`), `.${name}=`));
    s.raw = s; made.set(strings, (m = { s, two }));
  }
  return plain(m.s, ...values.flatMap((v, i) => {
    const name = m.two.get(i);
    if (name) return [v[0][v[1]], after((e: any) => (v[0][v[1]] = typeof v[0][v[1]] === "number" ? +e.target[name] : e.target[name]))];
    return [typeof v === "function" ? after(v) : v];
  }));
}
const after = (fn: any) => function (this: any, e: any) { const r = fn.call(this, e); draw(); r?.then?.(draw, draw); };
