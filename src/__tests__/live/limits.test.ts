// @vitest-environment node
// What one page may send: a server must not get slow, large or stop because of it. Everybody else goes on
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it, vi } from "vitest";
import { flush, json, store, type Store } from "../../index";
import { persist, serve, type ServeOptions } from "../../live/server";

const dir = mkdtempSync(join(tmpdir(), "limits-"));
afterAll(() => rmSync(dir, { recursive: true }));
/** A page by hand. `say` gives back what the server sends to it. */
const page = (list: Store<any>, options?: ServeOptions, send?: (text: string) => void) => {
  let hear!: (event: { data: string }) => void, got: any[] = [];
  serve(list, { send: send || ((text: string) => got.push(JSON.parse(text))), close() {}, addEventListener: (type: string, fn: any) => type === "message" && (hear = fn) } as any, options);
  const say = (message: object) => ((got = []), hear({ data: JSON.stringify(message) }), got);
  say({ hi: "", at: 0 });
  return say;
};
const before = Date.now() - 1e6;

describe("what one page may send", () => {
  it("the same question a thousand times gets one answer", () => {
    const list: any = store({ rows: Array.from({ length: 200 }, (_, id) => ({ id, n: 0 })) }), one = page(list), other = page(list, { canWrite: () => false });
    one({ ops: list.rows.map((row: any, i: number) => [before + i, "one", ["rows", [row.id], "n"], 1]) });
    const [answer] = other({ ops: Array.from({ length: 1000 }, () => [1, "other", ["rows"], 0]) });
    expect([answer.no.length, answer.ops.length, new Set(answer.ops.map(String)).size]).toEqual([1000, 200, 200]);
  });

  it("data can be 99 levels deep. More is refused, also a bit at a time, and the file can still be read", () => {
    const file = join(dir, "deep.jsonl"), list: any = store({ open: {} }), nest = (n: number): any => (n ? { a: nest(n - 1) } : {});
    persist(list, file);
    const say = page(list);
    expect(say({ ops: [[before, "one", ["open", "a"], nest(96)]] })[0].no).toBe(undefined);
    expect(say({ ops: [[before + 1, "one", ["open", "b"], nest(98)]] })[0].no).toEqual([0]);
    let depth = 0;
    for (let k = 0; k < 40; k++) if (!say({ ops: [[before + 2 + k, "one", ["open", ...Array(depth).fill("c"), "c"], { c: { c: {} } }]] })[0].no) depth += 1;
    const deep = (v: any): number => (v?.c ? 1 + deep(v.c) : 0);
    expect(deep(json(list).open)).toBeLessThan(99);
    for (let k = 0, way = ["open"]; k < 200; k++) say({ ops: [[before + 99 + k, "one", (way = [...way, "d"]), {}]] });
    const again: any = store({ open: {} });
    persist(again, file);
    expect(json(again)).toEqual(json(list));
  });

  it("a page that cannot be reached does not end the server", () => {
    const list: any = store({ n: 0 }), onError = vi.fn();
    let gone = false;
    page(list, { onError }, () => { if (gone) throw Error("not there"); });
    const say = page(list);
    gone = true;
    expect(say({ ops: [[before, "one", ["n"], 1]] })[0].no).toBe(undefined);
    list.n = 2;
    flush();
    expect([list.n, onError.mock.calls.map(([e]) => e.message)]).toEqual([2, ["not there"]]);
  });

  it("thousands of names from the future are not kept", () => {
    const file = join(dir, "names.jsonl"), list: any = store({ n: 0 });
    persist(list, file);
    const say = page(list);
    say({ ops: Array.from({ length: 3000 }, (_, i) => [Date.now() + 9e7 + i, "name" + i, ["n"], i]) });
    const again: any = store({ n: 0 });
    persist(again, file);
    page(again); // a start writes everything anew
    const all = readFileSync(file, "utf8").split("\n").filter((line) => line.includes('"all":1')).map((line) => JSON.parse(line).done?.length || 0);
    expect([again.n, all.at(-1)]).toEqual([2999, 999]);
  });
});
