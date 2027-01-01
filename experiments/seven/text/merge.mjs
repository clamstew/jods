// Two changes of one text, put together. Nothing of jods is needed for this.

/**
 * What was done to `a` to get `b`. plus: what came in before each letter of `a`. gone: which letters are not there any more.
 * The algorithm is that of Myers: it is quick when little is different, and a person types only a few letters in between.
 */
export function diff(a, b, max = 800) {
  let start = 0, end = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  while (end < a.length - start && end < b.length - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  const n = a.length - start - end, m = b.length - start - end, plus = {}, gone = new Set(), trace = [];
  const v = { 1: 0 };
  let d = 0, found = false;
  for (; !found && d <= Math.min(n + m, max); d += found ? 0 : 1) {
    trace.push({ ...v });
    for (let k = -d; k <= d && !found; k += 2) {
      let x = k === -d || (k !== d && v[k - 1] < v[k + 1]) ? v[k + 1] : v[k - 1] + 1;
      while (x < n && x - k < m && a[start + x] === b[start + x - k]) x++;
      v[k] = x;
      found = x >= n && x - k >= m;
    }
  }
  if (!found) {
    // Too much is different, for example another text was pasted: all of it is one change
    for (let i = 0; i < n; i++) gone.add(start + i);
    plus[start] = b.slice(start, start + m);
    return { plus, gone };
  }
  for (let x = n, y = m; d > 0; d--) {
    const was = trace[d], k = x - y, came = k === -d || (k !== d && was[k - 1] < was[k + 1]), from = came ? k + 1 : k - 1;
    x = was[from];
    y = x - from;
    if (came) plus[start + x] = b[start + y] + (plus[start + x] || "");
    else gone.add(start + x);
  }
  return { plus, gone };
}

/** Both changes of `base` in one text. At the same place, `a` comes first. */
export function merge(base, a, b) {
  if (base === a) return b;
  if (base === b) return a;
  const x = diff(base, a), y = diff(base, b);
  let out = "";
  for (let i = 0; i <= base.length; i++) {
    out += (x.plus[i] || "") + (y.plus[i] || "");
    if (i < base.length && !x.gone.has(i) && !y.gone.has(i)) out += base[i];
  }
  return out;
}
