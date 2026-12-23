// Shared micro-benchmark harness for the experimental core.
//
// Rules it enforces (the box has 4 shared cores, so absolute numbers drift):
//  - every variant of an op is calibrated to ~MS milliseconds per sample,
//  - samples are taken in interleaved rounds with a rotating start, so a noisy
//    moment hits every library about equally,
//  - each variant reports median and quartiles, in ns per operation,
//  - variants are built from separate source text (`fresh`) when two libraries
//    would otherwise share one closure literal and so one V8 feedback vector.
//
// Trust ratios within one op. Run the script in several processes and feed the
// JSON lines to agg.mjs for cross-process medians.

const now = () => Number(process.hrtime.bigint());

/** Compile `body` as its own function so it owns its type feedback. */
export function fresh(params, body) {
  return new Function(...params, body);
}

/**
 * @param {Record<string, Record<string, () => (() => unknown)>>} tests
 *   op name -> variant label -> factory returning the measured function.
 *   A factory may return `{ f, ops }` when one call performs `ops` operations.
 */
export function run(tests, opts = {}) {
  const rounds = +(process.env.ROUNDS || opts.rounds || 15);
  const MS = (opts.ms || 5) * 1e6;
  const only = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
  const out = {};
  let sink = 0;
  for (const [name, libs] of Object.entries(tests)) {
    if (only && !only.test(name)) continue;
    const L = [];
    for (const [l, mk] of Object.entries(libs)) {
      let made;
      try {
        made = mk();
      } catch (e) {
        (out[name] ??= {})[l] = { error: String(e && e.message) };
        continue;
      }
      const f = typeof made === "function" ? made : made.f;
      const ops = typeof made === "function" ? 1 : made.ops;
      let n = 1;
      for (;;) {
        const a = now();
        for (let i = 0; i < n; i++) sink += f() | 0;
        const d = now() - a;
        if (d > MS) {
          n = Math.max(1, Math.ceil((n * MS) / d));
          break;
        }
        n *= 2;
      }
      L.push({ l, f, n, ops, s: [] });
    }
    for (let r = -3; r < rounds; r++) {
      L.push(L.shift());
      for (const x of L) {
        const a = now();
        for (let i = 0; i < x.n; i++) sink += x.f() | 0;
        const d = (now() - a) / x.n / x.ops;
        if (r >= 0) x.s.push(d);
      }
    }
    for (const x of L) {
      x.s.sort((a, b) => a - b);
      (out[name] ??= {})[x.l] = [0.5, 0.25, 0.75].map(
        (q) => x.s[Math.floor(q * x.s.length)]
      );
    }
  }
  if (sink === 12345.678) console.error("?");
  return out;
}

export const fmt = (x) =>
  x == null || Number.isNaN(x)
    ? "-"
    : x < 100
      ? x.toFixed(1) + " ns"
      : x < 1e3
        ? x.toFixed(0) + " ns"
        : x < 1e6
          ? (x / 1e3).toFixed(x < 1e4 ? 2 : 1) + " us"
          : (x / 1e6).toFixed(2) + " ms";

export function print(out) {
  for (const [op, libs] of Object.entries(out)) {
    console.error(op);
    for (const [l, v] of Object.entries(libs)) {
      if (v.error) console.error("   ", l.padEnd(34), "ERROR", v.error);
      else
        console.error(
          "   ",
          l.padEnd(34),
          fmt(v[0]).padStart(10),
          "  iqr",
          fmt(v[1]),
          "-",
          fmt(v[2])
        );
    }
  }
}
