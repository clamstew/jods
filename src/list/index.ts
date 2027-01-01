/**
 * Optional keyed-list helper (`jods/list`).
 *
 * Reconcile `items` into a dedicated `parent` by key. Reuses DOM nodes so
 * reorder, insert, and delete keep identity and focus. Import from
 * `jods/list` so unused apps pay 0 bytes on `jods`, `jods/element`,
 * `jods/h`, and `jods/html`.
 */

import { arrange } from "../html/arrange";

export type ListKeyFn<T> = (item: T, index: number) => unknown;

export type ListRenderFn<T, N extends Element | Text = Element> = (
  item: T,
  index: number,
  node: N | undefined
) => N | null | undefined;

const lists = new WeakMap<ParentNode, Map<unknown, Node>>(); // lists: parent to key-node map

/**
 * Reconcile `items` into `parent` by key.
 *
 * `parent` should contain only list rows. `keyOf` should return a stable
 * primitive. `render(item, index, node)` receives the previous node for that
 * key (`undefined` on first create) and must return an `Element` or `Text`
 * node to keep. Do not return a `DocumentFragment` (it empties on the next
 * pass) or an `HtmlResult` (that throws a `TypeError`).
 *
 * Missing or duplicate keys skip that item. Unused row nodes are removed.
 */
export function reconcileList<T, N extends Element | Text = Element>(
  parent: ParentNode,
  items: ArrayLike<T> | null | undefined,
  keyOf: ListKeyFn<T>,
  render: ListRenderFn<T, N>
): void {
  const prev = lists.get(parent) || new Map<unknown, Node>(); // prev: previous key map
  const next = new Map<unknown, Node>(); // next: next key map
  const nodes: Node[] = []; // nodes: ordered row nodes
  const list = items || []; // list: items or empty
  const len = list.length; // len: item count
  let cur: ChildNode | null = parent.firstChild;
  let a = 0; // a: matching prefix length
  let inOrder = true;
  for (let i = 0; i < len; i++) {
    const item = list[i]; // item: current row value
    const key = keyOf(item, i); // key: row identity
    if (key == null || next.has(key)) {
      if (process.env.NODE_ENV !== "production") {
        console.warn(
          key == null
            ? "[jods/list] skip item with missing key"
            : "[jods/list] skip item with duplicate key"
        );
      }
      continue;
    }
    const node = render(item, i, prev.get(key) as N | undefined); // node: row node
    if (node == null) continue;
    next.set(key, node);
    nodes.push(node);
    if (inOrder) {
      if (node === cur) {
        cur = cur.nextSibling;
        a++;
      } else inOrder = false;
    }
  }
  const n = nodes.length;
  if (!n) {
    if (parent.firstChild) parent.textContent = "";
    lists.delete(parent);
    return;
  }
  lists.set(parent, next);
  if (inOrder && !cur) return;
  // Fast path: 2-node swap with matching prefix, middle, and suffix
  if (cur && n > a + 1 && ((parent as any).moveBefore || !(parent as any).contains((parent.getRootNode() as Document).activeElement))) {
    let b = n;
    let tail: ChildNode | null = parent.lastChild;
    while (b > a && tail && nodes[b - 1] === tail) {
      tail = tail.previousSibling;
      b--;
    }
    if (b - a > 1 && nodes[a] === tail && nodes[b - 1] === cur) {
      let mid: ChildNode | null = cur.nextSibling;
      let ok = true;
      for (let i = a + 1; i < b - 1; i++) {
        if (mid !== nodes[i]) {
          ok = false;
          break;
        }
        mid = mid.nextSibling;
      }
      if (ok && mid === tail) {
        const afterB = tail.nextSibling;
        const put = (node: Node, before: Node | null) =>
          (parent as any)[(parent as any).moveBefore ? "moveBefore" : "insertBefore"](node, before);
        put(tail, cur);
        if (a + 1 < b - 1) put(cur, afterB);
        return;
      }
    }
  }
  const rows = new Map<Node, number>(); // rows: the number of each node in `nodes`
  for (let i = 0; i < n; i++) rows.set(nodes[i], i);
  const places: number[] = []; // places: where each row is on the page now
  [...(parent as any).childNodes].forEach((node: ChildNode, i) => {
    if (rows.has(node)) places[rows.get(node)!] = i;
    else node.remove();
  });
  arrange(parent, places, nodes, null, (node) => node, (node, fn) => fn(node));
}
