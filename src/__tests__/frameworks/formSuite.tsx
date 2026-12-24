/** @jsxImportSource react */
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { useState } from "react";
import { createMemoryRouter, redirect, RouterProvider } from "react-router";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";

/** The same tests for jods/remix and jods/react-router, with a real router */
export function testForms({ defineStore, useJods, useJodsForm }: any) {
  const createCart = () =>
    defineStore({
      name: "cart",
      schema: { parse: (value: any) => value },
      defaults: { items: [] as string[] },
      handlers: {
        add: ({ current }: any) => current,
        remove: ({ current }: any) => current,
      },
    });

  /** Shows a page. `answer` ends the action that is running. */
  const show = (Page: () => any, loader: () => any = () => null) => {
    const waiting: ((value: any) => void)[] = [];
    const action = () => new Promise<any>((done) => waiting.push(done));
    const router = createMemoryRouter([
      {
        path: "/",
        Component: Page,
        action,
        loader,
        HydrateFallback: () => null,
      },
    ]);
    render(<RouterProvider router={router} />);
    return {
      answer: async (value: any) => {
        await waitFor(() => expect(waiting.length).toBeGreaterThan(0));
        await act(async () => waiting.shift()!(value));
      },
    };
  };

  const input = (name = "item") =>
    screen.findByLabelText<HTMLInputElement>(name);
  const type = async (value: string, name = "item") => {
    await input(name);
    await act(async () => {}); // 4.5 made new inputs when the store was ready
    fireEvent.input(screen.getByLabelText(name), { target: { value } });
  };
  const send = async (name = "item") =>
    act(async () =>
      screen.getByLabelText<HTMLInputElement>(name).form!.requestSubmit(),
    );
  /** Waits until nothing is being sent, and gives the text of the field */
  const text = async (name = "item") => {
    await waitFor(() =>
      expect(screen.getByRole("status").textContent).toBe("idle"),
    );
    return (await input(name)).value;
  };

  /** A page with one form */
  const page = (props: any = {}) => {
    const cart = createCart();
    return () => {
      const { Form, fetcher } = useJodsForm(cart, "add");
      return (
        <>
          <Form {...props}>
            <input name="item" aria-label="item" />
          </Form>
          <button
            onClick={() => fetcher.submit({ a: 1 }, { method: "post" })}
          />
          <output>{fetcher.state}</output>
        </>
      );
    };
  };

  // The Request of Node does not take the URLSearchParams of jsdom, but a text
  class TextRequest extends Request {
    constructor(url: string, { body, ...init }: RequestInit = {}) {
      super(url, body ? { ...init, body: String(body) } : init);
    }
  }
  beforeAll(() => void vi.stubGlobal("Request", TextRequest));
  afterAll(() => void vi.unstubAllGlobals());
  afterEach(cleanup);

  describe("while the page renders again", () => {
    /** Types a text, lets the page render again, and expects the same field */
    async function expectKept(renderAgain: () => void) {
      const before = await input();
      before.focus();
      await type("half a sentence");
      act(renderAgain);
      expect(screen.getByRole("status").textContent).toBe("again");
      expect(await input()).toBe(before);
      expect(before.value).toBe("half a sentence");
      expect(document.activeElement).toBe(before);
    }

    it("useJodsForm keeps typed text and focus", async () => {
      const cart = createCart();
      let set!: (text: string) => void;
      show(() => {
        const [state, setState] = useState("first");
        set = setState;
        const { Form } = useJodsForm(cart, "add");
        return (
          <Form>
            <input name="item" aria-label="item" />
            <output>{state}</output>
          </Form>
        );
      });
      await expectKept(() => set("again"));
    });

    it("useJods keeps typed text and focus when the store changes", async () => {
      const cart = createCart();
      show(() => {
        const { stores, actions } = useJods(cart, ["add"]);
        return (
          <actions.add.Form>
            <input name="item" aria-label="item" />
            <output>{stores.items.join()}</output>
          </actions.add.Form>
        );
      });
      await expectKept(() => {
        cart.store.items = ["again"];
      });
    });

    it("another handler gets its own hidden field", async () => {
      const cart = createCart();
      let set!: (handler: string) => void;
      show(() => {
        const [handler, setHandler] = useState("add");
        set = setHandler;
        const { Form } = useJodsForm(cart, handler);
        return (
          <Form>
            <input aria-label="item" />
          </Form>
        );
      });
      const field = async () =>
        (await input()).form!.querySelector<HTMLInputElement>(
          "[name=_jods_handler]",
        )!.value;
      expect(await field()).toBe("add");
      act(() => set("remove"));
      expect(await field()).toBe("remove");
    });
  });

  describe("after a form was sent", () => {
    it("as in 4.5: the form is empty after each send that worked", async () => {
      const { answer } = show(page());
      for (const item of ["milk", "bread"]) {
        await type(item);
        await send();
        await answer({ cart: { items: [item], errors: {} } });
        expect(await text()).toBe("");
      }
    });

    it("as in 4.5: useJods empties the form too", async () => {
      const cart = createCart();
      const { answer } = show(() => {
        const { actions } = useJods(cart, "add");
        return (
          <actions.add.Form>
            <input name="item" aria-label="item" />
            <output>{actions.add.fetcher.state}</output>
          </actions.add.Form>
        );
      });
      await type("milk");
      await send();
      await answer({ cart: { items: ["milk"] } });
      expect(await text()).toBe("");
    });

    it("as in 4.5: state of components in the form starts again", async () => {
      const Field = () => {
        const [value, setValue] = useState("");
        return (
          <input
            name="item"
            aria-label="item"
            value={value}
            onChange={(event) => setValue(event.target.value)}
          />
        );
      };
      const cart = createCart();
      const { answer } = show(() => {
        const { Form, fetcher } = useJodsForm(cart, "add");
        return (
          <Form>
            <Field />
            <output>{fetcher.state}</output>
          </Form>
        );
      });
      await type("milk");
      await send();
      await answer(null);
      expect(await text()).toBe("");
    });

    it("as in 4.5: the form is empty after a redirect to the same page", async () => {
      const { answer } = show(page());
      await type("milk");
      await send();
      await answer(redirect("/"));
      expect(await text()).toBe("");
    });

    it("a redirect empties the form, also when an earlier send had an error", async () => {
      const { answer } = show(page());
      await type("milk");
      await send();
      await answer({ errors: { item: ["Too short"] } });
      expect(await text()).toBe("milk");
      await send();
      await answer(redirect("/"));
      expect(await text()).toBe("");
    });

    it("as in 4.5: the form is empty after fetcher.submit()", async () => {
      const { answer } = show(page());
      await type("milk");
      fireEvent.click(screen.getByRole("button"));
      await answer(null);
      expect(await text()).toBe("");
    });

    it("as in 4.5: an edit form shows the new saved value", async () => {
      const cart = createCart();
      let saved = "Ada";
      const { answer } = show(
        () => {
          const { Form, fetcher } = useJodsForm(cart, "add");
          const { loaderData } = useJods(cart);
          return (
            <Form>
              <input
                name="item"
                aria-label="item"
                defaultValue={loaderData.name}
              />
              <select aria-label="size" defaultValue={loaderData.name}>
                <option>Ada</option>
                <option>ADA</option>
              </select>
              <output>{fetcher.state}</output>
            </Form>
          );
        },
        () => ({ name: saved }),
      );
      await type("ada");
      await send();
      saved = "ADA"; // the server cleans it up
      await answer(null);
      expect(await text()).toBe("ADA");
      expect(await text("size")).toBe("ADA");
    });

    it.each([
      ["in the store", { cart: { errors: { item: ["Too short"] } } }],
      ["in errors", { errors: ["Too short"] }],
      ["in error", { error: "Too short" }],
      ["an Error", { error: new Error("Too short") }],
    ])("keeps the text after an error: %s", async (_, data) => {
      const { answer } = show(page());
      const before = await input();
      await type("m");
      await send();
      await answer(data);
      expect(await text()).toBe("m");
      expect(await input()).toBe(before);
      await send();
      await answer({ cart: { errors: { item: [] }, error: null } });
      expect(await text()).toBe("");
    });

    it("keeps what people type while the form is being sent", async () => {
      const { answer } = show(page());
      await type("milk");
      await send();
      await type("bread");
      await answer(null);
      expect(await text()).toBe("bread");
      await send();
      await answer(null);
      expect(await text()).toBe("");
    });

    it("keeps the text in the same form of another row", async () => {
      const cart = createCart();
      const { answer } = show(() => {
        const { Form, fetcher } = useJodsForm(cart, "add");
        return (
          <>
            {["one", "two"].map((row) => (
              <Form key={row}>
                <input name="item" aria-label={row} />
              </Form>
            ))}
            <output>{fetcher.state}</output>
          </>
        );
      });
      await type("milk", "one");
      await type("half a sentence", "two");
      await send("one");
      await answer(null);
      expect(await text("one")).toBe("");
      expect(await text("two")).toBe("half a sentence");
    });

    it("calls onSubmit and onInput of the app, which can stop the send", async () => {
      const calls: string[] = [];
      show(
        page({
          onInput: () => calls.push("input"),
          onSubmit: (event: any) => {
            calls.push("submit");
            event.preventDefault();
          },
        }),
      );
      await type("milk");
      await send();
      expect(calls).toEqual(["input", "submit"]);
      expect(await text()).toBe("milk");
    });
  });
}
