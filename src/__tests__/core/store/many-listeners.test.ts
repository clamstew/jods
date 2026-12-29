import { expect, it, vi } from "vitest";
import { computed, onUpdate, store, flush } from "../../..";
import { batch } from "../../../batch";

// From the tenth listener on, an object remembers who hears of a write to a key.
const many = (s: any, n = 20) => Array.from({ length: n }, () => onUpdate(s, () => void s.other));

it("with many listeners, one that starts to read a key, stops, or comes later hears of the right writes", () => {
  const s = store({ other: 0, a: 0, b: 0, pick: "a" as "a" | "b" }), first = vi.fn(), later = vi.fn();
  many(s);
  flush();
  onUpdate(s, () => first(s[s.pick]));
  flush();
  first.mockClear();
  flush();
  s.b = 1;
  flush();
  expect(first).toHaveBeenCalledTimes(0);
  s.a = 1;
  flush();
  expect(first).toHaveBeenCalledTimes(1);
  s.pick = "b";
  flush();
  first.mockClear();
  flush();
  s.a = 2;
  flush();
  expect(first).toHaveBeenCalledTimes(0);
  s.b = 2;
  flush();
  expect(first).toHaveBeenLastCalledWith(2);

  const stop = onUpdate(s, () => later(s.b));
  s.b = 3;
  flush();
  expect(later).toHaveBeenLastCalledWith(3);
  stop();
  flush();
  s.b = 4;
  flush();
  expect(later).toHaveBeenCalledTimes(2);
  expect(first).toHaveBeenLastCalledWith(4);
});

it("a write while one of them runs does not forget what it read before", () => {
  const s = store({ other: 0, a: 0, b: 0, c: 0 }), seen = vi.fn();
  many(s);
  onUpdate(s, () => {
    s.c = s.a; // here it has not read b yet
    seen(s.a, s.b);
  });
  s.a = 1;
  s.b = 1;
  flush();
  expect(seen).toHaveBeenLastCalledWith(1, 1);
  s.b = 2;
  s.b = 3;
  flush();
  expect(seen).toHaveBeenLastCalledWith(1, 3);
});

it("new and deleted keys, whole objects, computed values and batches still reach everyone, in the same order", () => {
  const s = store<any>({ other: 0, a: 0, map: { x: 1 } }), ran: string[] = [], twice = computed(() => s.a * 2);
  many(s);
  onUpdate(s, () => void (s.a, ran.push("key")));
  onUpdate(s, () => void (Object.keys(s), ran.push("keys")));
  onUpdate(s, () => void (Object.assign({}, s), ran.push("spread")));
  onUpdate(s, () => void (twice(), ran.push("computed")));
  const hear = (write: () => void) => ((ran.length = 0), write(), ran.join());
  expect(hear(() => s.a++)).toBe("key,spread,computed");
  expect(hear(() => s.a++)).toBe("key,spread,computed");
  expect(hear(() => (s.fresh = 1))).toBe("keys,spread");
  expect(hear(() => s.fresh++)).toBe("spread");
  expect(hear(() => delete s.fresh)).toBe("keys,spread");
  expect(hear(() => (s.fresh = 1))).toBe("keys,spread");
  // "keys" is one run more than needed: after a batch, who read the list of keys runs too
  expect(hear(() => batch(s, () => (s.a++, s.other++)))).toBe("key,keys,spread,computed");
});
