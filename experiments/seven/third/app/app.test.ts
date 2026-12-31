// What a planning board does: take a card out, change it, put it back somewhere else.
import { afterEach, describe, expect, it } from "vitest";
import { flush, json, onUpdate, store } from "../../index";
import { history } from "../../history";
import { persist as saveHere } from "../../persist";
import { sync } from "../../live";
import { closeAll, device, open } from "../helpers/device";

afterEach(closeAll);
const start = () => ({ cards: [{ id: "a", column: "todo" }, { id: "b", column: "todo" }] });
/** As in the FAQ, "How do I reorder rows with drag and drop?", with the field `column` of rule 3 in "Save and share". */
const move = (s: any) => {
  const [card] = s.cards.splice(0, 1);
  card.column = "done";
  s.cards.splice(1, 0, card);
};
const after = [{ id: "b", column: "todo" }, { id: "a", column: "done" }];

describe("a row that splice(), pop() or shift() took out is changed and put back", () => {
  it("json()", () => {
    const s = store(start());
    json(s);
    move(s);
    expect(s.cards[1].column).toBe("done");
    expect(json(s).cards).toEqual(after);
  });
  it("undo and redo", () => {
    const s = store(start()), h = history(s);
    move(s);
    h.undo();
    expect(JSON.parse(JSON.stringify(s))).toEqual(start());
    h.redo();
    expect(JSON.parse(JSON.stringify(s)).cards).toEqual(after);
  });
  it.each(["jods/live", "jods/persist"])("%s: it is there after a reload", (name) => {
    const d = device(), save: any = name === "jods/persist" ? saveHere : undefined, one = open(d, start(), "app", save);
    move(one.s);
    flush();
    expect(JSON.parse(JSON.stringify(open(d, start(), "app", save).s)).cards).toEqual(after);
  });
  it("another person gets it", async () => {
    const mine: any = store(start()), theirs: any = store(start());
    const stop = [sync(mine, new BroadcastChannel("app-test") as any), sync(theirs, new BroadcastChannel("app-test") as any)];
    await new Promise((r) => setTimeout(r, 60));
    move(mine);
    await new Promise((r) => setTimeout(r, 60));
    stop.forEach((f) => f());
    expect(json(theirs).cards).toEqual(after);
  });
  it("who follows the row hears of a change that comes later", () => {
    const s = store(start()), seen: string[] = [];
    onUpdate(s, () => void seen.push(s.cards.map((c) => c.column).join()));
    const card = s.cards.pop()!;
    s.cards.unshift(card);
    flush();
    card.column = "done";
    flush();
    expect(seen.at(-1)).toBe("done,todo");
  });
});
