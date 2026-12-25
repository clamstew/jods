/**
 * Client `html` / `render` for `jods/html`. Kept out of `./runtime` so
 * `jods/html/hydrate` does not pay for this entry's paint path.
 */
import {
  Result,
  busy,
  commitInst,
  isHtmlResult,
  isSvgContext,
  keyOf,
  mountInst,
  views,
  type HtmlResult,
  type HtmlValue,
} from "./runtime";

export type { HtmlResult, HtmlValue };

/** `Symbol.for("jods.render")` */
const jodsRender = Symbol.for("jods.render");

class ClientResult extends Result {
  [jodsRender](root: ParentNode): void {
    render(root, this as unknown as HtmlResult);
  }
}

// The example is last: an editor takes ` @input` for a tag and ends the text there.
/**
 * What `render()` of an element returns. `null`, `undefined` and `false` show nothing.
 *
 * A render sets `.value` when the field shows something else, so keep what is typed in a store,
 * or a later render puts the old text back.
 *
 * ```ts
 * html`<ul>${notes.list.map(n => html`<li key=${n.id}>${n.text}</li>`)}</ul>
 *   <input .value=${note.text} @input=${e => note.text = e.target.value} />
 *   <button ?disabled=${!note.text} @click=${() => save(note)}>Save</button>`
 * ```
 */
export function html(
  strings: TemplateStringsArray,
  ...values: HtmlValue[]
): HtmlResult {
  return new ClientResult(strings, values) as unknown as HtmlResult;
}

// Remounts if `container` was cleared externally. A call from inside a render of the same
// container runs when that render is done; the last one wins.
/**
 * Shows `result` in `container`, outside of an element. The next call changes only what is
 * different, so focus and typed text stay.
 */
export function render(container: ParentNode, result: HtmlResult): void {
  if (!isHtmlResult(result)) {
    throw new TypeError("html`...` result required");
  }
  // Rows that move or leave can run code that renders this container again. That
  // render waits for this one, or both would change the same nodes.
  if (busy.has(container)) {
    busy.set(container, result);
    return;
  }
  busy.set(container, undefined);
  try {
    const inst = views.get(container as Node);
    if (
      inst?.strings === result.strings &&
      Object.is(inst.key, keyOf(result)) &&
      (inst.nodes.length
        ? inst.nodes.every((n) => n.parentNode === container)
        : !container.childNodes.length)
    )
      commitInst(inst, result.values);
    else
      mountInst(result, isSvgContext(container as Node), (nodes, made) => {
        // A setter may have asked for another template: do not show this one first.
        // It may have taken nodes from the page, so the next one starts fresh.
        if ((busy.get(container) || result).strings !== result.strings)
          return void views.delete(container);
        views.set(container as Node, made);
        container.replaceChildren(...nodes);
      });
  } finally {
    const next = busy.get(container);
    busy.delete(container);
    if (next) render(container, next as HtmlResult);
  }
}
