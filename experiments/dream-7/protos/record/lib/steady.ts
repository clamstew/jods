/** The places in `all` that can stay: the longest run that already goes up. What is new is undefined. */
export function steady(all: (number | undefined)[]): Set<number> {
  const ends: number[] = [];
  const before: number[] = [];
  all.forEach((value, i) => {
    if (value == null) return;
    let low = 0;
    let high = ends.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (all[ends[middle]]! < value) low = middle + 1;
      else high = middle;
    }
    before[i] = ends[low - 1];
    ends[low] = i;
  });
  const stay = new Set<number>();
  for (let i = ends.at(-1); i != null; i = before[i]) stay.add(i);
  return stay;
}
