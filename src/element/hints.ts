/**
 * Hints for `jods/element` in development: something that would not show, or
 * would go wrong, without an error. Call these only behind
 * `process.env.NODE_ENV !== "production"`, so the published build has none of it.
 *
 * A wrong hint is worse than none. If a check cannot be sure, leave it out.
 */

const said = new Set<string>(); // said: hints given so far
/** Say it once per kind of element, not once per render. */
function hint(el: Element, text: string): void {
  text = "[jods/element] <" + el.localName + "> " + text;
  if (!said.has(text)) console.warn(text);
  said.add(text);
}

/** `define("x-app", () => ...)`: the browser's own error does not say what to write. */
export function checkClass(name: string, ctor: any): void {
  if (typeof ctor != "function" || !ctor.prototype)
    console.warn(
      '[jods/element] define("' +
        name +
        '", ...) needs a class, not a function that renders. Write: class MyApp extends JodsElement { render() { return html`...`; } } MyApp.define("' +
        name +
        '");'
    );
}

/** A value in a template that shows a function's source code. */
const seen = new WeakSet<object>(); // seen: templates looked at
function checkValues(el: Element, v: any, r: Node): void {
  // v: render result or a value in it; r: render root
  // Rows mostly share one template, so the first and the last will do
  if (Array.isArray(v)) return [v[0], v[v.length - 1]].forEach((x) => checkValues(el, x, r));
  if (!v?.[Symbol.for("jods.render")] || !v.strings) return;
  const known = seen.has(v.strings);
  seen.add(v.strings);
  v.values.forEach((x: any, i: number) => {
    if (typeof x != "function") checkValues(el, x, r);
    else if (!known && !/=\s*["']?$/.test(v.strings[i]) && r.textContent!.includes(String(x)))
      hint(el, "shows the source code of a function. Call it in the template: ${total()}, not ${total}.");
  });
}

/** What render() returned is not shown. */
export function checkResult(el: Element, v: any, r: ParentNode): void {
  if (Array.isArray(v) && v.flat(9).some((x: any) => x?.[Symbol.for("jods.render")]))
    hint(
      el,
      "render() returned a list of html templates, which shows as [object Object]. Return html`${list}` instead."
    );
  else if (typeof v == "string" && /^\s*<[a-z]/i.test(v) && !r.childNodes.length)
    hint(el, "render() returned a string of HTML, which is not shown. Return html`...` from jods/html instead.");
  else if (typeof v?.then == "function")
    v.then((x: any) => {
      if (x?.nodeType || x?.[Symbol.for("jods.render")])
        hint(
          el,
          "has an async render(), so its result is not shown. Load the data in onconnect(), put it in a store, and read the store in render()."
        );
    });
  checkValues(el, v, r);
}

/** A form that loads the page again and sends nothing. */
export function checkForms(el: Element): void {
  (el as any)._root.addEventListener("submit", (e: SubmitEvent) => {
    const form = e.target as HTMLFormElement;
    const by = e.submitter; // by: the button that sent it; missing when a script made the event
    if (
      by === undefined ||
      ["action", "method", "target"].some((a) => form.hasAttribute(a) || by?.hasAttribute("form" + a)) ||
      [...(new FormData(form, by) as any)].length
    )
      return;
    // Other listeners may still call preventDefault()
    setTimeout(() => {
      if (!e.defaultPrevented)
        hint(
          el,
          'has a form that loads the page again, which loses all state. Add @submit=${...} to the form, or type="button" to a button that does not send it.'
        );
    });
  });
}

/** For the hints in src/index.dev.ts: whose tracker it is, and how often it painted. */
export function countPaint(tracker: any, el: Element): void {
  tracker.el = el;
  tracker.runs = -~tracker.runs;
}
