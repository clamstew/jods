import { afterEach, describe, expect, it, vi } from "vitest";
import { JodsElement } from "../../element";
import { flush } from "../../index";

// jsdom creates a CSSStyleSheet, but has no replaceSync and no adoptedStyleSheets.
const replaceSync = vi.fn();
(CSSStyleSheet.prototype as any).replaceSync = replaceSync;

let n = 0;
function mount(ctor: typeof JodsElement): JodsElement {
  const tag = `static-styles-${++n}`;
  ctor.define(tag);
  const el = document.createElement(tag) as JodsElement;
  document.body.append(el);
  return el;
}
const sheetsOf = (el: JodsElement) =>
  (el.shadowRoot as ShadowRoot).adoptedStyleSheets;

afterEach(() => {
  document.body.replaceChildren();
  replaceSync.mockClear();
  vi.restoreAllMocks();
});

describe("static styles", () => {
  it("puts CSS text into the shadow root, once for all elements", () => {
    class Box extends JodsElement {
      static shadow = true;
      static styles = "p { color: red }";
    }
    const a = mount(Box);
    const b = document.createElement(a.localName) as JodsElement;
    document.body.append(b);
    flush();
    expect(replaceSync.mock.calls).toEqual([["p { color: red }"]]);
    expect(sheetsOf(a)).toHaveLength(1);
    expect(sheetsOf(b)[0]).toBe(sheetsOf(a)[0]);
  });

  it("takes a list, keeps its order and shares text between classes", () => {
    const own = new CSSStyleSheet();
    class One extends JodsElement {
      static shadow = true;
      static styles = ["a { color: blue }", own];
    }
    class Two extends One {
      static styles = [...One.styles, "b { color: green }"];
    }
    const one = sheetsOf(mount(One));
    const two = sheetsOf(mount(Two));
    flush();
    expect(one[1]).toBe(own);
    expect(two).toHaveLength(3);
    expect(two[0]).toBe(one[0]);
    expect(two[1]).toBe(own);
  });

  it("is there before build(), which can add to it", () => {
    const extra = new CSSStyleSheet();
    class Box extends JodsElement {
      static shadow = true;
      static styles = "i { color: red }";
      build(root: ShadowRoot) {
        root.adoptedStyleSheets = [...root.adoptedStyleSheets, extra];
      }
    }
    flush();
    expect(sheetsOf(mount(Box))[1]).toBe(extra);
  });

  it("warns without a shadow root and leaves the page alone", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    class Box extends JodsElement {
      static styles = "p { color: red }";
    }
    mount(Box);
    flush();
    expect(warn.mock.calls.flat().join()).toContain(
      "static styles needs static shadow",
    );
    expect(replaceSync).not.toHaveBeenCalled();
  });

  it("flattens a list inside a list", () => {
    class One extends JodsElement {
      static shadow = true;
      static styles: (string | CSSStyleSheet)[] = ["u { color: red }"];
    }
    class Two extends One {
      static styles = [One.styles, "s { color: red }"] as any;
    }
    flush();
    expect(sheetsOf(mount(Two))).toHaveLength(2);
  });

  it("still renders when the browser refuses the styles", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    class Box extends JodsElement {
      static shadow = true;
      static styles = { box: "a-class-name" } as any;
      render() {
        return document.createTextNode("here");
      }
    }
    // Browsers throw when the list holds something else. jsdom takes anything.
    Object.defineProperty(ShadowRoot.prototype, "adoptedStyleSheets", {
      configurable: true,
      set() {
        throw new TypeError("Failed to convert value to 'CSSStyleSheet'.");
      },
    });
    try {
      expect(mount(Box).shadowRoot!.textContent).toBe("here");
    } finally {
      delete (ShadowRoot.prototype as any).adoptedStyleSheets;
    }
    flush();
    expect(error).toHaveBeenCalledOnce();
  });

  it("still renders without a global CSSStyleSheet, as in linkedom", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("CSSStyleSheet", undefined);
    class Box extends JodsElement {
      static shadow = true;
      static styles = "q { color: red }";
      render() {
        return document.createTextNode("here");
      }
    }
    try {
      expect(mount(Box).shadowRoot!.textContent).toBe("here");
    } finally {
      vi.unstubAllGlobals();
    }
    flush();
    expect(error).toHaveBeenCalledOnce();
  });
});
