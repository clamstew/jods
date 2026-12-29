import { describe, expect, it } from "vitest";
import { store } from "../../core/store";
import { json } from "../../json";
import { diff } from "../../diff";
import { sync, type SyncOptions } from "../../test/withFilter";
import { assign } from "../../core/store/engine";
import { flush } from "../../index";

/** Two stores that start equal. What `A` sends goes to `B` as text, at once. */
function pair(init: () => any, options: SyncOptions<any> = {}) {
  const sent: any[] = [];
  const there: any = { send() {}, onmessage: null };
  const here: any = {
    onmessage: null,
    send(data: string) {
      sent.push(JSON.parse(data).changes);
      there.onmessage({ data });
    },
  };
  const A = store<any>(init());
  const B = store<any>(init());
  sync(here, A, { throttleMs: 0, ...options });
  sync(there, B, { throttleMs: 0 });
  return { A, B, sent };
}

const init = () => ({ x: 1, user: { name: "Ann" }, list: ["a", "b"] });
const asJson = (s: any) => JSON.parse(JSON.stringify(json(s)));

describe("jods/sync and undefined", () => {
  it("a new key that is undefined does not arrive as {}", () => {
    const { A, B, sent } = pair(init);
    A.error = undefined;
    flush();
    A.user.note = undefined;
    flush();
    expect("error" in B).toBe(false);
    expect("note" in B.user).toBe(false);
    expect(sent).toEqual([]); // nothing to say
    A.error = "no network";
    flush();
    A.user.note = "hi";
    flush();
    expect(json(B)).toEqual(json(A));
    A.error = undefined;
    flush(); // a key that was there goes, as before
    expect("error" in B).toBe(false);
  });

  it("other changes in the same message still arrive", () => {
    const { A, B } = pair(init);
    assign(A, { error: undefined, x: 2, user: { name: "Bo", note: undefined } });
    flush();
    expect(asJson(B)).toEqual(asJson(A));
    expect(asJson(B)).toEqual({ ...init(), x: 2, user: { name: "Bo" } });
  });

  it("deleting a key that was undefined does not make one", () => {
    const { A, B } = pair(init);
    A.error = undefined;
    delete A.error;
    A.user.note = undefined;
    delete A.user.note;
    expect(json(B)).toEqual(init());
  });

  it.each<[string, (list: any[]) => unknown, any[]]>([
    ["push", (l) => l.push(undefined), ["a", "b", null]],
    ["push with more after it", (l) => l.push(undefined, "c"), ["a", "b", null, "c"]],
    ["an empty slot", (l) => (l[3] = "d"), ["a", "b", null, "d"]],
    ["the last item", (l) => (l[1] = undefined), ["a", null]],
    ["an item before the last", (l) => (l[0] = undefined), [null, "b"]],
    ["push and pop", (l) => (l.push(undefined), l.pop()), ["a", "b"]],
    ["a value over undefined", (l) => (l.push(undefined), (l[2] = "c")), ["a", "b", "c"]],
  ])("in a list it is null, as in JSON: %s", (_name, change, want) => {
    const { A, B } = pair(init);
    change(A.list);
    flush();
    expect(json(B).list).toEqual(want);
    expect(asJson(A).list).toEqual(want);
    A.list.push("later");
    flush();
    expect(json(B).list).toEqual([...want, "later"]);
  });

  it("works in rows, in lists of lists, and in objects with numbers as keys", () => {
    const { A, B } = pair(() => ({ rows: [{ id: 1, tags: ["a"] }], byId: { 1: "a" } }));
    A.rows[0].note = undefined;
    flush();
    A.rows[0].tags.push(undefined);
    flush();
    A.byId[2] = undefined;
    flush();
    A.rows.push({ id: 2, note: undefined });
    flush();
    expect(json(B)).toEqual({ rows: [{ id: 1, tags: ["a", null] }, { id: 2 }], byId: { 1: "a" } });
    expect(Object.keys(B.byId)).toEqual(["1"]);
  });

  it("sends only what older versions read the same way", () => {
    const { A, sent } = pair(init);
    A.list.push(undefined);
    flush();
    assign(A, { x: undefined, error: undefined });
    flush();
    expect(sent).toEqual([{ list: { 2: { __added: null } } }, { x: { __old: 1 } }]);
  });

  it("callbacks get the change that is sent, and may edit it", () => {
    const seen: any[] = [];
    const { A, B, sent } = pair(init, {
      mapToPatch: (changes: any) => {
        seen.push(JSON.parse(JSON.stringify(changes)));
        flush();
        if (changes.user) changes.user.pet.__added.name = "other";
        return changes;
      },
    });
    A.list.push(undefined);
    flush();
    A.user.pet = { name: "Rex" };
    flush();
    expect(seen[0]).toEqual(sent[0]);
    expect(B.user.pet.name).toBe("other");
    expect(A.user.pet.name).toBe("Rex"); // the change was a copy
    A.x = 2;
    flush();
    expect(sent.at(-1)).toEqual({ x: { __old: 1, __new: 2 } });
  });

  it("a rule for paths sees the same change", () => {
    const { A, B } = pair(init, { sensitiveKeys: ["user.secret"] });
    A.user.secret = undefined;
    flush();
    A.user.note = undefined;
    flush();
    A.list.push(undefined);
    flush();
    expect(json(B)).toEqual({ ...init(), list: ["a", "b", null] });
  });

  it("an empty object is still sent, and diff() is as it was", () => {
    const { A, B } = pair(init);
    A.empty = {};
    flush();
    A.user = {};
    flush();
    expect(json(B)).toEqual({ x: 1, user: {}, list: ["a", "b"], empty: {} });
    expect(diff({}, { a: undefined })).toEqual({ a: { __added: undefined } });
    expect(Object.keys((diff({}, { a: undefined }) as any).a)).toEqual(["__added"]);
  });
});
