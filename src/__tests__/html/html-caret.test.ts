import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { html, render } from "../../html";
import { flush } from "../../index";

// Setting `.value` moves the caret to the end. See issue #372.
describe("the caret when `.value` changes in the focused field", () => {
  let root: HTMLElement;
  beforeEach(() => {
    root = document.createElement("div");
    document.body.replaceChildren(root);
  });
  afterEach(() => document.body.replaceChildren());

  const views = {
    input: (v: string) => html`<input .value=${v} />`,
    textarea: (v: string) => html`<textarea .value=${v}></textarea>`,
  };
  type Field = HTMLInputElement;

  /** `|` in `from` and `to` is the caret, two of them are a selection. */
  const check = (tag: keyof typeof views, from: string, to: string) => {
    const text = (s: string) => s.replace(/\|/g, "");
    const range = (s: string) => {
      const start = s.indexOf("|");
      return [start, Math.max(start, s.lastIndexOf("|") - 1)];
    };
    render(root, html``);
    render(root, views[tag](text(from)));
    const el = root.firstElementChild as Field;
    el.focus();
    const [a, b] = range(from);
    el.setSelectionRange(a, b, "backward");
    render(root, views[tag](text(to)));
    expect(el.value).toBe(text(to));
    expect([el.selectionStart, el.selectionEnd]).toEqual(range(to));
    if (a !== b) expect(el.selectionDirection).toBe("backward");
  };

  for (const tag of ["input", "textarea"] as const) {
    it.each([
      ["hel|lo world", "hel|lo there", "change after it"],
      ["hel|lo", "oh hel|lo", "insert before it"],
      ["hello wo|rld", "wo|rld", "delete before it"],
      ["hello|", "hello there|", "at the end, it stays at the end"],
      ["|", "hello|", "an empty field"],
      ["|hello|", "|hello| there", "all selected"],
      ["he|llo wo|rld", "oh he|llo wo|rld!", "a selection"],
      ["hel|lo", "HEL|LO", "every letter changes"],
      ["5555|-", "555-5|", "an app that adds dashes"],
      ["12349| 5678", "1234 9|567 8", "an app that adds spaces"],
      ["1,239|4", "12,39|4", "an app that moves a comma"],
      ["abcd|", "ab|", "shorter text"],
    ])(`<${tag}>: %s to %s (%s)`, (from, to) => check(tag, from, to));

    it(`<${tag}>: random edits before or after it`, () => {
      let seed = 3;
      const rnd = (n: number) => (seed = (seed * 16807) % 2147483647) % n;
      // Digits before the caret and letters after it, so one edit has one right answer.
      const str = (from: string, n: number) => Array.from({ length: n }, () => from[rnd(4)]).join("");
      for (let i = 0; i < 300; i++) {
        const a = str("1234", 1 + rnd(5));
        const b = str("abcd", 1 + rnd(5));
        const next = rnd(2) ? [str("5678", rnd(5)) + a, b] : [a, str("efgh", rnd(5)) + b];
        check(tag, a + "|" + b, next.join("|"));
      }
    });
  }

  it("typing goes on behind a suggestion that was picked", () => {
    render(root, views.input("ap"));
    const el = root.firstElementChild as Field;
    el.focus();
    el.setSelectionRange(2, 2);
    render(root, views.input("apple"));
    el.setRangeText(" pie", el.selectionStart!, el.selectionEnd!, "end");
    flush();
    expect(el.value).toBe("apple pie");
  });

  it("does not run away when the text changes on both sides", () => {
    render(root, views.input("The cat sat on a mat. The end"));
    const el = root.firstElementChild as Field;
    el.focus();
    el.setSelectionRange(7, 7);
    render(root, views.input("he cat sat on a mat. The end!"));
    flush();
    expect(Math.abs(el.selectionStart! - 6)).toBeLessThan(5);
  });

  it("leaves the caret alone when the text is the same", () => check("input", "he|llo", "he|llo"));

  it("types without a selection still work", () => {
    for (const [type, a, b] of [["number", "1", "2"], ["email", "a@b.c", "d@e.f"], ["date", "2020-01-01", "2020-01-02"]]) {
      const view = (v: string) => html`<input type=${type} .value=${v} />`;
      render(root, html``);
      render(root, view(a));
      const el = root.firstElementChild as Field;
      el.focus();
      render(root, view(b));
      flush();
      expect(el.value).toBe(b);
    }
  });

  it("a field without the focus does not get it", () => {
    render(root, views.input("abc"));
    render(root, views.input("abcd"));
    flush();
    expect((root.firstElementChild as Field).value).toBe("abcd");
    expect(document.activeElement).toBe(document.body);
  });

  it("works in a shadow root", () => {
    const host = document.createElement("div");
    root.append(host);
    const shadow = host.attachShadow({ mode: "open" });
    render(shadow, views.input("hello"));
    const el = shadow.firstElementChild as Field;
    el.focus();
    el.setSelectionRange(2, 2);
    render(shadow, views.input("oh hello"));
    flush();
    expect(el.selectionStart).toBe(5);
  });

  it("a component whose `value` is not text", () => {
    customElements.define("x-number-field", class extends HTMLElement {
      value = 0;
      selectionStart = 1;
    });
    const view = (v: number) => html`<x-number-field tabindex="0" .value=${v}></x-number-field>`;
    render(root, view(12));
    const el = root.firstElementChild as HTMLElement & { value: number };
    el.focus();
    render(root, view(34));
    flush();
    expect(el.value).toBe(34);
  });
});
