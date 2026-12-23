/**
 * Optional keyed-list helper (`jods/list`).
 *
 * Reconcile `items` into a dedicated `parent` by key. Reuses DOM nodes so
 * reorder, insert, and delete keep identity and focus. Import from
 * `jods/list` so unused apps pay 0 bytes on `jods`, `jods/element`,
 * `jods/h`, and `jods/html`.
 */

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
  }
  prev.forEach((node, key) => {
    const kept = next.get(key); // kept: reused or replacement node
    if (kept !== node && node.parentNode) node.parentNode.removeChild(node);
  });
  const tree = parent.getRootNode() as Document | ShadowRoot; // tree: document or shadow root
  const active = (tree.activeElement ||
    (typeof document != "undefined" ? document.activeElement : null)) as
    | HTMLElement
    | null; // active: focused element before moves
  const start =
    active && "selectionStart" in active
      ? (active as HTMLInputElement).selectionStart
      : null; // start: caret start
  const end =
    active && "selectionEnd" in active
      ? (active as HTMLInputElement).selectionEnd
      : null; // end: caret end
  let cursor: Node | null = parent.firstChild; // cursor: next expected child
  let rows: Set<Node> | undefined; // rows: kept row nodes, built on first use
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    // A kept row that moves down sits in front of the one we want: step over
    // it and let its own turn move it, so the rows between stay where they are.
    // Placed rows are always behind the cursor, so a kept row here is unplaced.
    if (
      node !== cursor &&
      cursor &&
      cursor.nextSibling === node &&
      (rows ||= new Set(nodes)).has(cursor)
    )
      cursor = node;
    if (node !== cursor) parent.insertBefore(node, cursor);
    else cursor = cursor.nextSibling;
  }
  while (cursor) {
    const leftover = cursor.nextSibling; // leftover: sibling after unused child
    parent.removeChild(cursor);
    cursor = leftover;
  }
  if (
    active &&
    active.isConnected &&
    (parent === active || parent.contains(active)) &&
    tree.activeElement !== active &&
    typeof active.focus == "function"
  ) {
    active.focus();
    if (start != null && typeof (active as HTMLInputElement).setSelectionRange == "function") {
      try {
        (active as HTMLInputElement).setSelectionRange(start, end);
      } catch {
        /* input types without selection */
      }
    }
  }
  lists.set(parent, next);
}
