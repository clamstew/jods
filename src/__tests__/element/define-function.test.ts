import { expect, it } from "vitest";
import { JodsElement } from "../../element";
import { html } from "../../html";
import { store } from "../../index";

type User = { name: string };

// No class, and no types to repeat: they come from the defaults.
JodsElement.define(
  "fn-card",
  { user: null as User | null, size: 40 },
  ({ user, size }) => html`<b width=${size.toFixed()}>${user?.name}</b>`
);

const s = store({ count: 0 });
JodsElement.define("fn-counter", {}, () => html`<button @click=${() => s.count++}>${s.count}</button>`);

it("a component without a class", async () => {
  const card = document.createElement("fn-card") as JodsElement & { user: User };
  card.setAttribute("size", "64");
  card.user = { name: "Pip" };
  document.body.append(card);
  expect(card.innerHTML).toContain('width="64"');
  card.user = { name: "Dewey" };
  await Promise.resolve();
  expect(card.textContent).toBe("Dewey");

  const counter = document.createElement("fn-counter");
  document.body.append(counter);
  counter.querySelector("button")!.click();
  await Promise.resolve();
  expect(counter.textContent).toBe("1");
});
