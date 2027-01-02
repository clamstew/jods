/**
 * `jods/list` move minimization and a seeded random reconcile check.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { reconcileList } from "../../list";
import { flush } from "../../index";

let root: HTMLUListElement;
let moves: Node[]; // moves: rows passed to insertBefore that were already in root

function row(key: string | number, _i: number, node: HTMLLIElement | undefined) {
  const li = node ?? document.createElement("li");
  li.dataset.id = String(key);
  return li;
}

const paint = (keys: readonly (string | number)[]) =>
  reconcileList(root, keys, (k) => k, row);

const ids = () =>
  Array.from(root.childNodes).map((n) => (n as HTMLElement).dataset?.id);

/** Seeded PRNG (mulberry32) so a failure replays. */
function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

beforeEach(() => {
  document.body.innerHTML = "";
  root = document.createElement("ul");
  document.body.appendChild(root);
  moves = [];
  const insertBefore = root.insertBefore;
  root.insertBefore = function <T extends Node>(node: T, ref: Node | null): T {
    if (node.parentNode === root) moves.push(node);
    return insertBefore.call(this, node, ref) as T;
  };
});

afterEach(() => {
  document.body.innerHTML = "";
});

describe("jods/list moves", () => {
  const keys = Array.from({ length: 50 }, (_, i) => i);

  it("moves only the two swapped rows when distant rows trade places", () => {
    paint(keys);
    const before = Array.from(root.children);
    const next = keys.slice();
    [next[1], next[48]] = [next[48], next[1]];
    paint(next);
    expect(ids()).toEqual(next.map(String));
    expect(moves).toHaveLength(2);
    expect(new Set(moves)).toEqual(new Set([before[1], before[48]]));
    // every row keeps its node
    for (const k of keys) expect(root.children[next.indexOf(k)]).toBe(before[k]);
  });

  it("moves one row for move-to-end, move-to-front, and a single-row move", () => {
    paint(keys);
    const toEnd = [...keys.slice(1), 0];
    paint(toEnd);
    expect(ids()).toEqual(toEnd.map(String));
    expect(moves).toHaveLength(1);

    moves.length = 0;
    paint(keys);
    expect(ids()).toEqual(keys.map(String));
    expect(moves).toHaveLength(1);

    moves.length = 0;
    const mid = keys.filter((k) => k !== 10);
    mid.splice(30, 0, 10);
    paint(mid);
    expect(ids()).toEqual(mid.map(String));
    expect(moves).toHaveLength(1);
  });

  it("moves no kept row when rows are removed or inserted", () => {
    paint(keys);
    const fewer = keys.filter((k) => k % 7 !== 3);
    paint(fewer);
    expect(ids()).toEqual(fewer.map(String));
    expect(moves).toHaveLength(0);

    const more = fewer.flatMap((k) => (k % 5 ? [k] : ["n" + k, k]));
    paint(more);
    expect(ids()).toEqual(more.map(String));
    expect(moves).toHaveLength(0);
  });

  it("still removes a foreign child that sits in front of the wanted row", () => {
    paint(["a", "b", "c"]);
    const [a, b, c] = Array.from(root.children);
    const foreign = document.createElement("i");
    root.insertBefore(foreign, a);
    paint(["a", "b", "c"]);
    expect(Array.from(root.childNodes)).toEqual([a, b, c]);
    expect(foreign.parentNode).toBeNull();

    const foreign2 = document.createElement("i");
    root.insertBefore(foreign2, b);
    paint(["b", "a", "c"]);
    expect(Array.from(root.childNodes)).toEqual([b, a, c]);
    expect(foreign2.parentNode).toBeNull();
  });

  it("does not move a focused row that only gets stepped over", () => {
    const paintInputs = (list: string[]) =>
      reconcileList(
        root,
        list,
        (k) => k,
        (k, _i, node: HTMLLIElement | undefined) => {
          const li = node ?? document.createElement("li");
          li.dataset.id = k;
          if (!li.firstChild) li.appendChild(document.createElement("input"));
          return li;
        }
      );
    paintInputs(["a", "b", "c", "d"]);
    const input = root.children[1].firstChild as HTMLInputElement;
    input.value = "typed";
    input.focus();
    input.setSelectionRange(2, 4);
    let blurred = 0;
    input.addEventListener("blur", () => blurred++);

    // a and d trade places around the focused row.
    paintInputs(["d", "b", "c", "a"]);
    flush();
    expect(ids()).toEqual(["d", "b", "c", "a"]);
    expect(moves).not.toContain(input.parentNode);
    expect(blurred).toBe(0);
    expect(document.activeElement).toBe(input);
    expect(input.value).toBe("typed");
    expect([input.selectionStart, input.selectionEnd]).toEqual([2, 4]);

    // The focused row itself moves: focus, value and caret come back.
    paintInputs(["b", "d", "c", "a"]);
    flush();
    expect(ids()).toEqual(["b", "d", "c", "a"]);
    expect(document.activeElement).toBe(input);
    expect(input.value).toBe("typed");
    expect([input.selectionStart, input.selectionEnd]).toEqual([2, 4]);
  });

  it("matches a reference model on seeded random reconciles", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const rand = rng(0xc0ffee);
    const pick = (n: number) => Math.floor(rand() * n);
    for (let round = 0; round < 400; round++) {
      root.replaceChildren();
      const parent = root;
      const byKey = new Map<unknown, Node>(); // byKey: model of kept rows
      for (let step = 0; step < 8; step++) {
        // Random subset in random order, sometimes with duplicate / missing keys.
        const pool = Array.from({ length: 12 }, (_, i) => i);
        for (let i = pool.length - 1; i > 0; i--) {
          const j = pick(i + 1);
          [pool[i], pool[j]] = [pool[j], pool[i]];
        }
        const list: (number | null)[] = pool.slice(0, pick(13));
        if (list.length && rand() < 0.2) list.splice(pick(list.length), 0, list[pick(list.length)]);
        if (rand() < 0.15) list.splice(pick(list.length + 1), 0, null);
        // Sometimes a foreign child lands anywhere among the rows.
        if (rand() < 0.25) {
          parent.insertBefore(
            document.createElement("i"),
            parent.childNodes[pick(parent.childNodes.length + 1)] || null
          );
        }
        // Sometimes a row is replaced by a fresh node, or dropped by render.
        const fresh = rand() < 0.15 ? pool[pick(pool.length)] : -1;
        const drop = rand() < 0.1 ? pool[pick(pool.length)] : -1;
        reconcileList<number | null, HTMLLIElement>(
          parent,
          list,
          (k) => k,
          (k, i, node) => {
            if (k === drop) return null;
            return row(k as number, i, k === fresh ? undefined : node);
          }
        );
        const want: Node[] = [];
        const seen = new Set<unknown>();
        const nextByKey = new Map<unknown, Node>();
        for (const k of list) {
          if (k == null || seen.has(k)) continue;
          seen.add(k);
          if (k === drop) continue;
          const got = Array.from(parent.childNodes).find(
            (n) => (n as HTMLElement).dataset?.id === String(k)
          )!;
          // identity: the same node unless render made a fresh one
          if (byKey.has(k) && k !== fresh) expect(got).toBe(byKey.get(k));
          else if (byKey.has(k)) expect(got).not.toBe(byKey.get(k));
          nextByKey.set(k, got);
          want.push(got);
        }
        expect(Array.from(parent.childNodes)).toEqual(want);
        byKey.clear();
        nextByKey.forEach((n, k) => byKey.set(k, n));
      }
    }
    warn.mockRestore();
  });

  it("clears all rows cleanly when reconciled with an empty list or all-null renders", () => {
    paint([1, 2, 3, 4]);
    const oldFirst = root.firstChild;
    expect(root.children).toHaveLength(4);

    paint([]);
    expect(root.childNodes).toHaveLength(0);

    // Re-populating creates fresh nodes rather than reusing detached ones
    paint([1, 2]);
    expect(ids()).toEqual(["1", "2"]);
    expect(root.firstChild).not.toBe(oldFirst);

    // All-null render also clears
    reconcileList(root, [1, 2], (k) => k, () => null);
    expect(root.childNodes).toHaveLength(0);
  });

  it("handles in-order update with zero DOM moves, adjacent 2-node swap, and full reverse", () => {
    const seq = [0, 1, 2, 3, 4, 5, 6, 7];
    paint(seq);
    const before = Array.from(root.children);

    // In-order update: 0 moves and identical nodes
    moves.length = 0;
    paint(seq);
    expect(moves).toHaveLength(0);
    expect(Array.from(root.children)).toEqual(before);

    // Adjacent 2-node swap (2 and 3)
    moves.length = 0;
    const adj = [0, 1, 3, 2, 4, 5, 6, 7];
    paint(adj);
    expect(ids()).toEqual(adj.map(String));
    expect(moves).toHaveLength(1);
    for (const k of seq) expect(root.children[adj.indexOf(k)]).toBe(before[k]);

    // Full reverse
    const rev = [...adj].reverse();
    paint(rev);
    expect(ids()).toEqual(rev.map(String));
    for (const k of seq) expect(root.children[rev.indexOf(k)]).toBe(before[k]);
  });
});
