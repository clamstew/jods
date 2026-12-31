import { afterEach, expect, it } from "vitest";
import { json } from "../../index";
import { closeAll } from "../helpers/device";
import { world } from "./nobody.test";
afterEach(closeAll);

const setup = () => {
  const w = world(["ann", "bob"], [], () => ({ cards: [{ id: "x", title: "X", due: "", labels: [] }, { id: "y", title: "Y" }] })), { ann, bob } = w.pages;
  w.run();
  bob.act((s: any) => (s.cards[1].title = "Y by Bob"));
  bob.act((s: any) => (s.cards[0].title = "X by Bob"));
  bob.act((s: any) => (s.cards[0].due = "2027-01-05"));
  bob.act((s: any) => s.cards[0].labels.push("urgent"));
  w.run();
  ann.act((s: any) => s.cards.splice(0, 1));
  w.run();
  return { ...w, ann, bob };
};
it("one press of Undo takes back one step, also while somebody else has deleted a card in which I worked", () => {
  const { ann, bob, run } = setup();
  expect(bob.h.currentIndex).toBe(4);
  bob.act((_: any, h: any) => h.undo()); // once
  run();
  ann.act((_: any, h: any) => h.undo()); // Ann wants the card back
  run();
  const now = { x: json(bob.s).cards.find((c: any) => c.id === "x"), index: bob.h.currentIndex };
  const redone: any[] = [];
  while (bob.h.canRedo) { bob.act((_: any, h: any) => h.redo()); redone.push(JSON.stringify(json(bob.s).cards)); }
  console.log("after one undo:", JSON.stringify(now), "\nredo:", redone.join("\n      "));
  // "Deleting a row and taking that back gives you the row with everything that others did in it meanwhile."
  expect(now.x).toEqual({ id: "x", title: "X by Bob", due: "2027-01-05", labels: ["urgent"] });
});
