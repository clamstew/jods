// #747: two tabs reordering a list without ids must not duplicate or drop a card.
import { afterEach, describe, expect, it } from "vitest";
import { flush, json } from "../../index";
import { history } from "../../history";
import { closeAll, device, open } from "../helpers/device";

afterEach(() => {
  closeAll();
  localStorage.clear();
});

const titles = (s: any) => json(s).cards.map((c: any) => c.title).sort();
const start = () => ({ cards: [{ title: "A" }, { title: "B" }, { title: "C" }] });

const walk = (seed: number, undo: boolean) => {
  let n = (seed * 2654435761) >>> 0 || 1;
  const rnd = (k: number) => ((n = (n * 1664525 + 1013904223) >>> 0) % k);
  const d = device();
  const a = open(d, start(), "cards"), b = open(d, start(), "cards");
  const ha = undo ? history(a.s) : undefined, hb = undo ? history(b.s) : undefined;
  d.hear();
  for (let step = 0; step < 60; step++) {
    const tab = rnd(2) ? a : b;
    const cards = tab.s.cards;
    const kind = rnd(undo ? 4 : 3);
    if (kind === 0 && cards.length > 1) {
      const i = rnd(cards.length), j = rnd(cards.length);
      const tmp = cards[i];
      cards[i] = cards[j];
      cards[j] = tmp;
    } else if (kind === 1) cards.reverse();
    else if (kind === 2 && cards.length > 1) cards.push(cards.shift());
    else if (undo) (tab === a ? ha : hb)!.undo();
    flush();
    if (rnd(3) === 0) d.hear();
  }
  d.hear();
  return { a, b };
};

describe("id-less list reorder (#747)", () => {
  it("keeps each card once when one tab swaps and the other reverses", () => {
    const d = device();
    const a = open(d, start(), "cards"), b = open(d, start(), "cards");
    d.hear();
    const tmp = a.s.cards[0];
    a.s.cards[0] = a.s.cards[1];
    a.s.cards[1] = tmp;
    flush();
    b.s.cards.reverse();
    flush();
    d.hear();
    expect(titles(a.s)).toEqual(["A", "B", "C"]);
    expect(titles(b.s)).toEqual(["A", "B", "C"]);
    expect(json(a.s).cards).toEqual(json(b.s).cards);
  });

  it("keeps each card once across 40 concurrent reorder seeds", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const { a, b } = walk(seed, false);
      expect(titles(a.s), `seed ${seed}`).toEqual(["A", "B", "C"]);
      expect(titles(b.s), `seed ${seed}`).toEqual(["A", "B", "C"]);
      expect(json(a.s).cards, `seed ${seed}`).toEqual(json(b.s).cards);
      closeAll();
    }
  });

  it("keeps each card once across 40 reorder and undo seeds", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const { a, b } = walk(seed, true);
      expect(titles(a.s), `seed ${seed}`).toEqual(["A", "B", "C"]);
      expect(titles(b.s), `seed ${seed}`).toEqual(["A", "B", "C"]);
      expect(json(a.s).cards, `seed ${seed}`).toEqual(json(b.s).cards);
      closeAll();
    }
  });
});
