/**
 * JodsElement.define(tag): static registration, idempotency, return type, SSR.
 */
import { describe, it, expect, afterEach } from "vitest";
import { JodsElement } from "../../element";
import { flush } from "../../index";

let uid = 0;
function uniqueName(prefix: string) {
  return `${prefix}-${++uid}`;
}

const originalCustomElements = globalThis.customElements;

afterEach(() => {
  if (globalThis.customElements !== originalCustomElements) {
    Object.defineProperty(globalThis, "customElements", {
      value: originalCustomElements,
      configurable: true,
      writable: true,
    });
  }
});

describe("JodsElement.define", () => {
  it("registers from a static block via this.define(tag)", () => {
    const tag = uniqueName("je-static-block");
    class BlockCounter extends JodsElement {
      static {
        this.define(tag);
      }
    }
    flush();
    expect(customElements.get(tag)).toBe(BlockCounter);
  });

  it("registers when SubClass.define(tag) is called externally", () => {
    const tag = uniqueName("je-static-ext");
    class ExtCounter extends JodsElement {}
    ExtCounter.define(tag);
    flush();
    expect(customElements.get(tag)).toBe(ExtCounter);
  });

  it("is idempotent when define(tag) is called twice (HMR-safe)", () => {
    const tag = uniqueName("je-static-idem");
    class First extends JodsElement {}
    class Second extends JodsElement {}
    flush();
    expect(First.define(tag)).toBe(First);
    expect(() => First.define(tag)).not.toThrow();
    expect(() => Second.define(tag)).not.toThrow();
    expect(customElements.get(tag)).toBe(First);
  });

  it("returns the subclass constructor itself", () => {
    const tag = uniqueName("je-static-ret");
    class RetCounter extends JodsElement {
      static label = "ret";
    }
    const returned = RetCounter.define(tag);
    flush();
    expect(returned).toBe(RetCounter);
    expect(returned.label).toBe("ret");

    const chainedTag = uniqueName("je-static-chain");
    const Chained = class extends JodsElement {
      static kind = "chain";
    }.define(chainedTag);
    flush();
    expect(Chained.kind).toBe("chain");
    expect(customElements.get(chainedTag)).toBe(Chained);
  });

  it("is a no-op that still returns this when customElements is missing", () => {
    class SsrCounter extends JodsElement {}
    Object.defineProperty(globalThis, "customElements", {
      value: undefined,
      configurable: true,
      writable: true,
    });
    const tag = uniqueName("je-static-ssr");
    flush();
    expect(globalThis.customElements).toBeUndefined();
    expect(SsrCounter.define(tag)).toBe(SsrCounter);
  });
});
