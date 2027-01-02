/**
 * Compile-time check: JodsElement subclasses can declare `static props`
 * and `declare` matching instance fields.
 */
import { describe, it, expect } from "vitest";
import { JodsElement } from "../../element";
import { flush } from "../../index";

describe("JodsElement static props types", () => {
  it("accepts a plain-object static props declaration", () => {
    class Badge extends JodsElement {
      static props = {
        label: "",
        maxItems: 10,
        disabled: false,
        user: null as { name: string } | null,
      };
      declare label: string;
      declare maxItems: number;
      declare disabled: boolean;
      declare user: { name: string } | null;
      render() {
        this.textContent = `${this.label}:${this.maxItems}:${this.disabled}:${
          this.user ? this.user.name : "-"
        }`;
      }
    }
    flush();
    expect(Badge.props.maxItems).toBe(10);
    expect(Badge).toBeTypeOf("function");
  });
});
