/**
 * Compile-time check: JodsElement build/root/render typing works for light
 * DOM and shadow DOM subclasses, including existing override signatures.
 */
import { describe, it, expect } from "vitest";
import {
  JodsElement,
  type JodsRenderChild,
  type JodsRenderResult,
} from "../../element";
import { h } from "../../h";
import { html } from "../../html";
import { flush } from "../../index";

type Expect<T extends true> = T;
type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2
    ? true
    : false;

describe("JodsElement root and render types", () => {
  it("accepts light DOM, shadow DOM, and existing build(root) overrides", () => {
    class LightHtml extends JodsElement {
      build(root: HTMLElement) {
        root.append(h("b", null, "light"));
      }
      render(): Node {
        return h("i", null, "ok");
      }
    }

    class LightParent extends JodsElement {
      build(root: ParentNode) {
        root.append("parent");
      }
      render(): void {
        this.textContent = "void";
      }
    }

    class LightUnion extends JodsElement {
      build(root: ShadowRoot | HTMLElement) {
        root.append("union");
      }
      render(): undefined {
        return undefined;
      }
    }

    class Shadowed extends JodsElement {
      static shadow = true;
      build(root: ShadowRoot) {
        root.append(h("b", null, "shadow"));
      }
      render(): Node[] {
        return [h("span", null, "a"), h("span", null, "b")];
      }
    }

    class ShadowParent extends JodsElement {
      static shadow = true;
      build(root: ParentNode) {
        root.append("shadow-parent");
      }
      render(): JodsRenderResult {
        return html`<b>html</b>`;
      }
    }

    class NullRender extends JodsElement {
      render(): null {
        return null;
      }
    }

    class FalseRender extends JodsElement {
      render(): false {
        return false;
      }
    }

    class MixedArray extends JodsElement {
      render(): JodsRenderChild[] {
        return [h("b"), "text", 1, null, false, [h("i")]];
      }
    }

    type LightRoot = LightHtml["root"];
    type ShadowRootType = Shadowed["root"];
    type _LightRoot = Expect<Equal<LightRoot, ShadowRoot | LightHtml>>;
    type _ShadowRoot = Expect<Equal<ShadowRootType, ShadowRoot | Shadowed>>;

    flush();
    expect(LightHtml).toBeTypeOf("function");
    expect(LightParent).toBeTypeOf("function");
    expect(LightUnion).toBeTypeOf("function");
    expect(Shadowed.shadow).toBe(true);
    expect(ShadowParent).toBeTypeOf("function");
    expect(NullRender).toBeTypeOf("function");
    expect(FalseRender).toBeTypeOf("function");
    expect(MixedArray).toBeTypeOf("function");
    void (0 as unknown as _LightRoot);
    void (0 as unknown as _ShadowRoot);
  });
});
