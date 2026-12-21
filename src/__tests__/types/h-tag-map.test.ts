/**
 * Compile-time check: h() infers HTMLElementTagNameMap element types,
 * including custom elements declared on that map.
 */
import { describe, it, expect } from "vitest";
import { h } from "../../h";

type Expect<T extends true> = T;
type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2
    ? true
    : false;

class TypeMapEl extends HTMLElement {
  ping(): string {
    return "ok";
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "jods-h-type-map": TypeMapEl;
  }
}

describe("jods/h tag map types", () => {
  it("infers standard HTML tags, custom tag-map elements, and string fallbacks", () => {
    const button = h("button", { type: "button" }, "+");
    const input = h("input", { type: "text" });
    const custom = h("jods-h-type-map");
    const unknown = h("x-unregistered-h-tag");
    const dynamicTag: string = "div";
    const dynamic = h(dynamicTag);

    type _Button = Expect<Equal<typeof button, HTMLButtonElement>>;
    type _Input = Expect<Equal<typeof input, HTMLInputElement>>;
    type _Custom = Expect<Equal<typeof custom, TypeMapEl>>;
    type _Unknown = Expect<Equal<typeof unknown, HTMLElement>>;
    type _Dynamic = Expect<Equal<typeof dynamic, HTMLElement>>;
    type _Ping = Expect<Equal<typeof custom.ping, () => string>>;

    button.disabled = true;
    input.value = "n";

    expect(button).toBeInstanceOf(HTMLButtonElement);
    expect(input).toBeInstanceOf(HTMLInputElement);
    expect(custom.tagName).toBe("JODS-H-TYPE-MAP");
    expect(unknown.tagName).toBe("X-UNREGISTERED-H-TAG");
    expect(dynamic.tagName).toBe("DIV");
    void (0 as unknown as _Button);
    void (0 as unknown as _Input);
    void (0 as unknown as _Custom);
    void (0 as unknown as _Unknown);
    void (0 as unknown as _Dynamic);
    void (0 as unknown as _Ping);
  });
});
