/**
 * Keyed rows for a hole of `jods/html`. Import `each` only where a list needs it.
 */
import { EachResult, type EachKeyFn, type EachRenderFn } from "./each-result";

export type { EachKeyFn, EachRenderFn };

/** What `each()` returns. A hole of `html` draws it. */
export type EachList = {
  readonly items: ArrayLike<unknown> | null | undefined;
};

/**
 * Rows of `items`, by key. The parent reads the list and the keys. Each row
 * watches only what `renderRow` reads, so a change in one row does not draw the others.
 *
 * ```js
 * html`<tbody>${each(rows, (row) => row.id, (row) => html`<tr key=${row.id}><td>${row.label}</td></tr>`)}</tbody>`
 * ```
 */
export function each<T>(
  items: ArrayLike<T> | null | undefined,
  keyOf: EachKeyFn<T>,
  renderRow: EachRenderFn<T>
): EachList {
  const list = items || [];
  // Read the keys now, so the parent hears of a swap or a new row, and not of a field of one row.
  for (let i = 0; i < list.length; i++) keyOf(list[i], i);
  return new EachResult(items, keyOf, renderRow);
}
