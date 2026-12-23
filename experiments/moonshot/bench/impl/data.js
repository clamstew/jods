let nextId = 1;
const A = ["pretty", "large", "big", "small", "tall", "short", "long", "handsome", "plain", "quaint"];
const N = ["table", "chair", "house", "bbq", "desk", "car", "pony", "cookie", "sandwich", "burger"];
export function build(n) {
  const out = new Array(n);
  for (let i = 0; i < n; i++) out[i] = { id: nextId++, label: A[i % 10] + " " + N[(i * 7) % 10] };
  return out;
}
