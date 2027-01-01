import { it, expect } from "vitest";
import { store, onUpdate, json, computed, flush } from "../../index";
it("a store inside a store counts as one with it", () => {
  const inner = store({ n: 0, list: [{ t: 1 }] }), outer = store({ inner, x: 0 }), deep = store({ a: { b: [inner] } });
  const log: any[] = [];
  onUpdate(outer, () => void log.push("all"));
  onUpdate(outer, () => void log.push(JSON.stringify(json(outer))));
  onUpdate(deep, () => void log.push("deep" + JSON.stringify(json(deep))));
  const sum = computed(() => (json(outer) as any).inner.n);
  onUpdate(inner, () => void log.push("in" + inner.n));
  log.length = 0;
  inner.n++; flush();
  expect(log).toEqual(["in1", "all", '{"inner":{"n":1,"list":[{"t":1}]},"x":0}', 'deep{"a":{"b":[{"n":1,"list":[{"t":1}]}]}}']); // its own readers first, then those of the stores around it
  expect(sum()).toBe(1);
  log.length = 0;
  inner.list[0].t++; flush();
  expect(log).toEqual(["all", '{"inner":{"n":1,"list":[{"t":2}]},"x":0}', 'deep{"a":{"b":[{"n":1,"list":[{"t":2}]}]}}']);
  const later = store<any>({ y: 0 }); onUpdate(later, () => void log.push("later")); later.y = 1; later.inner = inner; flush(); log.length = 0; inner.n++; flush();
  expect(log).toContain("later");
  outer.inner.n++; expect(inner.n).toBe(3); expect(sum()).toBe(3);
});
