/**
 * Puts `rows` in this order in front of `end`, and moves as few of the rows that are there now as
 * it can: the longest run that is in the right order already stays where it is. What has the focus
 * always stays. A move would take the focus, or make Chrome scroll to it.
 *
 * A row is a node, or something with several: `first` gives its first node, `each` goes through
 * those that are in `parent`, or through all of them when the row is new.
 */
export function arrange<Row>(
  parent: any,
  places: number[], // places: where each row is now, for example 3. A new row has none
  rows: Row[],
  end: Node | null,
  first: (row: Row) => any,
  each: (row: Row, fn: (node: any) => void, parent: any) => void
): void {
  let focused = -1, focus: any; // focused: the row with the focus
  if (places.length && parent.contains((focus = parent.getRootNode().activeElement)))
    for (let i = 0; i < rows.length; i++) if (places[i] >= 0) each(rows[i], (node) => node.contains(focus) && (focused = i), parent);
  // best[n]: where the best run of n + 1 rows starts, as [row, place, the next one of that run]
  const best: any[] = [];
  for (let i = rows.length; i--; ) {
    const place = places[i];
    // A new row is in no run, and neither is one that is on the wrong side of the focus.
    if (!(place >= 0) || (i - focused) * (place - places[focused]) < 0) continue;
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
    if (stay?.[0] === row) stay = stay[2];
    else {
      // moveBefore() keeps frames and animations. Safari does not have it.
      const put = (node: any): void => parent[parent.moveBefore && node.parentNode === parent ? "moveBefore" : "insertBefore"](node, stay ? first(stay[0]) : end);
      each(row, put, parent);
    }
  }
}
