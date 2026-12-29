/**
 * `extends JodsElement<typeof X.props>` types the props everywhere.
 * The type check is the test: each @ts-expect-error must be an error.
 */
import { expect, it } from "vitest";
import { JodsElement } from "../../element";
import { html } from "../../html";
import { flush } from "../../index";

type Item = { id: number; text: string };

export class ItemList extends JodsElement<typeof ItemList.props> {
  static props = {
    items: [] as readonly Item[],
    size: 40,
    chosen: null as Item | null,
    onSelect: (_id: number): void => {},
  };
  get first(): string | undefined {
    return this.items[0]?.text;
  }
  render({ items, size, chosen }: ItemList) {
    // @ts-expect-error size is a number
    const wrong: string = size;
    void wrong;
    return html`${size.toFixed()} ${chosen?.text} ${items.map((i) => i.text)}`;
  }
}
ItemList.define("typed-item-list");

declare global {
  interface HTMLElementTagNameMap {
    "typed-item-list": ItemList;
  }
}

it("types props inside, outside and from querySelector", async () => {
  document.body.append(document.createElement("typed-item-list"));
  const el = document.querySelector("typed-item-list")!;
  el.items = [{ id: 1, text: "Acorn" }];
  el.onSelect = (id) => id.toFixed();
  flush();
  expect(el.first).toBe("Acorn");
  await Promise.resolve();
  expect(el.textContent).toContain("Acorn");
  el.remove();
});

// Only for the type check.
export function errors(el: ItemList) {
  // @ts-expect-error not a list of items
  el.items = [1];
  // @ts-expect-error not a number
  el.size = "40";
  // @ts-expect-error no such prop
  el.sise = 40;
}

// The other ways still work.
export class Plain extends JodsElement {
  static props = { size: 40 };
  render({ size }: typeof Plain.props) {
    return html`${size.toFixed()}`;
  }
}
export class ThisArgument extends JodsElement<typeof ThisArgument.props> {
  static props = { size: 40 };
  render({ size }: this) {
    return html`${size.toFixed()}`;
  }
}
/* eslint-disable @typescript-eslint/no-empty-object-type, @typescript-eslint/no-unsafe-declaration-merging */
type MergedProps = typeof Merged.props;
export class Merged extends JodsElement {
  static props = { size: 40 };
}
export interface Merged extends MergedProps {}
export const merged = (el: Merged): number => el.size;

export const accepts = (ctor: typeof JodsElement): JodsElement => new ctor();
export const accepted = () => [ItemList, Plain, Merged].map(accepts);
