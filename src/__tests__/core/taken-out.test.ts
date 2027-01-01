// A row that splice(), pop() or shift() took out is changed, and put back at another place: a card on a board, for example
import { afterEach, describe, expect, it } from "vitest";
import { json, onUpdate, store } from "../../index";
import { history } from "../../history";
import { persist } from "../../persist";

const start = () => ({ cards: [{ id: "a", column: "todo" }, { id: "b", column: "todo" }] });
const move = (s: ReturnType<typeof start>) => {
  const [card] = s.cards.splice(0, 1);
  card.column = "done";
  s.cards.splice(1, 0, card);
};
const after = [{ id: "b", column: "todo" }, { id: "a", column: "done" }];
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe("a row that was taken out, changed and put back", () => {
  afterEach(() => localStorage.clear());

  it("json() has the change", () => {
    const s = store(start());
    json(s);
    move(s);
    expect(s.cards[1].column).toBe("done");
    expect(json(s).cards).toEqual(after);
  });

  it("undo() takes the change back too, and redo() brings it back", () => {
    const s = store(start()), h = history(s);
    move(s);
    h.flush();
    h.undo();
    expect(JSON.parse(JSON.stringify(s))).toEqual(start());
    h.redo();
    expect(JSON.parse(JSON.stringify(s)).cards).toEqual(after);
  });

  it("persist() saves the change", async () => {
    const one = store(start()), two = store(start());
    persist(localStorage, one, { key: "board" });
    one.cards[0].column = "todo ";
    await wait(400); // it has saved once
    move(one);
    await wait(400);
    persist(localStorage, two, { key: "board" });
    expect(json(two).cards).toEqual(after);
  });

  it("who listens hears of a change that comes later", () => {
    const s = store(start()), seen: string[] = [];
    onUpdate(s, () => void seen.push(s.cards.map((c) => c.column).join()));
    const card = s.cards.pop()!;
    s.cards.unshift(card);
    card.column = "done";
    expect(seen.at(-1)).toBe("done,todo");
  });

  it("is the same object as before", () => {
    const s = store(start()), last = s.cards[1];
    expect(s.cards.pop()).toBe(last);
    expect(s.cards.splice(0, 1)[0].id).toBe("a");
    expect(s.cards.pop()).toBeUndefined();
    expect(store({ n: [3, 1, 2] }).n.sort()).toEqual([1, 2, 3]);
  });
});
