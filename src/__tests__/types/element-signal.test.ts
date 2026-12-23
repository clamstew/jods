/**
 * Compile-time check: JodsElement exposes a connect-scoped AbortSignal getter.
 */
import { describe, it, expect } from "vitest";
import { JodsElement } from "../../element";

type Expect<T extends true> = T;
type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2
    ? true
    : false;

describe("JodsElement signal types", () => {
  it("types this.signal as AbortSignal", () => {
    class SearchBox extends JodsElement {
      onconnect() {
        const signal: AbortSignal = this.signal;
        expect(signal).toBeDefined();
      }
    }
    type SignalType = Expect<Equal<SearchBox["signal"], AbortSignal>>;
    const ok: SignalType = true;
    expect(ok).toBe(true);
    expect(SearchBox).toBeTypeOf("function");
  });
});
