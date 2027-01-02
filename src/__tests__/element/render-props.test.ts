import { expect, it } from "vitest";
import { JodsElement } from "../../element";
import { html } from "../../html";
import { flush } from "../../index";

type User = { name: string };

class UserCard extends JodsElement {
  static props = { user: null as User | null, size: 40 };
  declare user: User | null;
  declare size: number;
  render({ user, size }: UserCard) {
    return html`<b width=${size.toFixed()}>${user?.name}</b>`;
  }
}
UserCard.define("render-props-card");

it("render() gets the element, so its props can be taken out", async () => {
  const card = document.createElement("render-props-card") as UserCard;
  card.setAttribute("size", "64");
  card.user = { name: "Pip" };
  document.body.append(card);
  const b = card.querySelector("b")!;
  flush();
  expect([b.textContent, b.getAttribute("width")]).toEqual(["Pip", "64"]);

  card.user = { name: "Dewey" };
  card.size = 32;
  await Promise.resolve();
  expect([b.textContent, b.getAttribute("width")]).toEqual(["Dewey", "32"]);
  expect(card.querySelector("b")).toBe(b);
  card.remove();
});

// Only for the type check: code from before render() got an argument.
export class Base extends JodsElement {
  refresh() {
    return this.render?.();
  }
}
export class WithOwnParameter extends JodsElement {
  render(force = false) {
    return force ? null : undefined;
  }
}
export const paint = (el: JodsElement) => el.render?.();
