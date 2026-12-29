/**
 * Compile-time check: JodsElement.define preserves the subclass constructor
 * type for static blocks, external calls, and chained class expressions.
 */
import { describe, it, expect } from "vitest";
import { JodsElement } from "../../element";
import { flush } from "../../index";

type Expect<T extends true> = T;
type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2
    ? true
    : false;

describe("JodsElement.define types", () => {
  it("preserves the subclass constructor type", () => {
    class BlockCounter extends JodsElement {
      static {
        this.define("acorn-counter-types-block");
      }
    }

    class AcornCounter extends JodsElement {
      static acorns = 1;
    }
    const defined: typeof AcornCounter = AcornCounter.define(
      "acorn-counter-types-ext"
    );

    const Chained = class AcornChained extends JodsElement {
      static chained = true;
    }.define("acorn-counter-types-chain");
    const chainedAgain: typeof Chained = Chained.define(
      "acorn-counter-types-chain"
    );

    type _Defined = Expect<Equal<typeof defined, typeof AcornCounter>>;
    type _ChainedAgain = Expect<Equal<typeof chainedAgain, typeof Chained>>;
    type _ChainedFlag = Expect<Equal<(typeof Chained)["chained"], boolean>>;
    type _AcornFlag = Expect<Equal<(typeof defined)["acorns"], number>>;

    flush();
    expect(customElements.get("acorn-counter-types-block")).toBe(BlockCounter);
    expect(defined.acorns).toBe(1);
    expect(Chained.chained).toBe(true);
    expect(chainedAgain).toBe(Chained);
    void (0 as unknown as _Defined);
    void (0 as unknown as _ChainedAgain);
    void (0 as unknown as _ChainedFlag);
    void (0 as unknown as _AcornFlag);
  });
});
