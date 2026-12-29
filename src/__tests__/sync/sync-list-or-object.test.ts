import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { json, store, flush } from "../../index";
import { diff } from "../../diff";
import { patch } from "../../sync";
import { sync, type SyncOptions } from "../../test/withFilter";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

/** Two stores that hear each other, and what the first one sent. */
function pair(init: () => any, o: SyncOptions<any> = {}, there: SyncOptions<any> = o) {
  const sent: string[] = [];
  const ends: any[] = [0, 1].map((i) => ({
    onmessage: null,
    send(data: string) {
      if (!i) sent.push(data);
      ends[1 - i].onmessage({ data });
    },
  }));
  const [a, b] = ends.map(() => store<any>(init()));
  sync(ends[0], a, { throttleMs: 0, ...o });
  sync(ends[1], b, { throttleMs: 0, ...there });
  return { a, b, sent };
}

const changes: [string, unknown, unknown][] = [
  ["an empty object, then a list", {}, [7, 1]],
  ["an object, then a list", { x: 1, 0: "zero" }, ["a"]],
  ["an object, then an empty list", { x: 1 }, []],
  ["a list, then an object", [7, 1], { x: 1 }],
  ["a list, then an empty object", [7, 1], {}],
  ["an empty list, then an object", [], { x: 1 }],
  ["a list, then an object with numbers as keys", ["a", "b"], { 1: "b", 5: "f" }],
];

describe("a list that becomes an object, or the other way round (#449)", () => {
  it.each(changes)("%s: sync() sends it whole", (_, before, after) => {
    const { a, b } = pair(() => ({ value: structuredClone(before), n: 0 }));
    a.value = structuredClone(after);
    flush();
    expect(json(b)).toEqual({ value: after, n: 0 });
    // and the way back
    b.value = structuredClone(before);
    flush();
    expect(json(a)).toEqual({ value: before, n: 0 });
  });

  it.each(changes)("%s: patch() of a diff() gives the new state", (_, before, after) => {
    const old = { deep: [{ value: before }] };
    const next = { deep: [{ value: after }] };
    const change: any = diff(old, next);
    expect(change).toEqual({ deep: { 0: { value: { __old: before, __new: after } } } });
    expect(patch(structuredClone(old), change)).toEqual(next);
  });

  it("changes after it arrive too", () => {
    const { a, b } = pair(() => ({ value: {} }));
    a.value = [{ id: 1 }];
    flush();
    a.value.push({ id: 2 });
    flush();
    b.value[0].id = 9;
    flush();
    a.value = { open: true };
    flush();
    b.value.more = 1;
    flush();
    expect(json(a)).toEqual({ value: { open: true, more: 1 } });
    expect(json(b)).toEqual(json(a));
  });

  it("blocked keys do not leave, in the old or the new value", () => {
    const { a, b, sent } = pair(
      () => ({ users: [{ name: "Ada", pw: "s3cret" }] }),
      { sensitiveKeys: ["pw"] },
      {}
    );
    a.users = { ada: { name: "Ada", pw: "s3cret" } };
    flush();
    expect(json(b)).toEqual({ users: { ada: { name: "Ada" } } });
    expect(sent.join()).not.toContain("s3cret");
  });

  it("a blocked value on this side is not replaced by the other side", () => {
    const { a, b } = pair(
      () => ({ users: [{ name: "Ada", pw: "mine" }] }),
      {},
      { sensitiveKeys: ["pw"] }
    );
    a.users = { ada: { name: "Ada" } };
    expect(b.users[0].pw).toBe("mine");
  });
});
