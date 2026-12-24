/** @jsxImportSource react */
import { act, cleanup, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { defineStore } from "../../../frameworks/remix/defineStore";
import { useJods } from "../../../frameworks/remix/useJods";
import { useJodsForm } from "../../../frameworks/remix/useJodsForm";

// Like the real one, fetcher.Form is the same component in every render
vi.mock("@remix-run/react", () => {
  const Form = (props: any) => <form {...props} />;
  return {
    useFetcher: () => ({ Form, state: "idle" }),
    useLoaderData: () => ({}),
    useMatches: () => [],
  };
});

afterEach(cleanup);

const createCart = () =>
  defineStore({
    name: "cart",
    schema: { parse: (value: any) => value },
    defaults: { items: [] as string[] },
    handlers: { add: ({ current }) => current, remove: ({ current }) => current },
  });

const show = (Page: () => any) => render(<Page />);

const input = () => screen.getByRole<HTMLInputElement>("textbox");

/** Types a text, lets the page render again, and expects the same field */
function expectKept(renderAgain: () => void) {
  const before = input();
  before.focus();
  before.value = "half a sentence";
  act(renderAgain);
  expect(screen.getByRole("status").textContent).toBe("again");
  expect(input()).toBe(before);
  expect(input().value).toBe("half a sentence");
  expect(document.activeElement).toBe(before);
}

it("useJodsForm: a new render keeps typed text and focus", () => {
  const cart = createCart();
  let set!: (text: string) => void;
  show(() => {
    const [text, setText] = useState("first");
    set = setText;
    const { Form } = useJodsForm(cart, "add");
    return (
      <Form>
        <input name="item" />
        <output>{text}</output>
      </Form>
    );
  });
  expectKept(() => set("again"));
});

it("useJods: a change in the store keeps typed text and focus", () => {
  const cart = createCart();
  show(() => {
    const { stores, actions } = useJods(cart, ["add"]);
    return (
      <actions.add.Form>
        <input name="item" />
        <output>{stores.items.join()}</output>
      </actions.add.Form>
    );
  });
  expectKept(() => {
    cart.store.items = ["again"];
  });
});

it("useJodsForm: another handler gets its own hidden field", () => {
  const cart = createCart();
  let set!: (handler: string) => void;
  show(() => {
    const [handler, setHandler] = useState("add");
    set = setHandler;
    const { Form } = useJodsForm(cart, handler);
    return <Form />;
  });
  const field = () =>
    document.querySelector<HTMLInputElement>("[name=_jods_handler]")!.value;
  expect(field()).toBe("add");
  act(() => set("remove"));
  expect(field()).toBe("remove");
});
