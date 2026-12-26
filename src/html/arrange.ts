/**
 * Puts `rows` in this order in front of `end`, and moves as few of `old`, the ones that are
 * there now, as it can: the longest run that is in the right order already stays where it is.
 * What has the focus always stays. A move would take the focus, or make Chrome scroll to it.
 *
 * A row is a node, or something with several: `first` gives its first node, `each` goes through all.
 */
export function arrange<Row>(
  parent: any,
  old: Row[],
  rows: Row[],
  end: Node | null,
  first: (row: Row) => any = (row) => row,
  each: (row: Row, fn: (node: any) => void) => void = (row, fn) => fn(row)
): void {
  const places = new Map<Row, number>();
  old.forEach((row, i) => places.set(row, i));
  const focus = parent.getRootNode().activeElement;
  let focused = -1;
  if (parent.contains(focus)) rows.forEach((row, i) => each(row, (node) => node.contains(focus) && (focused = i)));
  const focusedAt = places.get(rows[focused])!;
  // best[n]: where the best run of n + 1 rows starts, as [row, place, the next one of that run]
  const best: any[] = [];
  for (let i = rows.length; i--; ) {
    const place = places.get(rows[i])!;
    // A new row is in no run, and neither is one that is on the wrong side of the focus.
    if (place == null || (i - focused) * (place - focusedAt) < 0) continue;
    let low = 0, high = best.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (best[middle][1] > place) low = middle + 1;
      else high = middle;
    }
    best[low] = [rows[i], place, best[low - 1]];
  }
  let stay = best.pop();
  for (const row of rows) {
    // A move can run the code of a component, and that can take a row away.
    while (stay && first(stay[0]).parentNode !== parent) stay = stay[2];
    if (stay && stay[0] === row) stay = stay[2];
    else {
      const before = stay ? first(stay[0]) : end;
      // moveBefore() keeps frames and animations. Safari does not have it.
      each(row, (node) => parent[parent.moveBefore && node.parentNode === parent ? "moveBefore" : "insertBefore"](node, before));
    }
  }
}
