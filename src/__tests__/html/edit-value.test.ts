import { describe, expect, it } from "vitest";
import { html, render } from "../../html";

// Experiment for #447: IDEA=e npx vitest run src/__tests__/html/edit-value.test.ts
describe.skipIf(!/^ek?$/.test(process.env.IDEA ?? ""))(
  "`value=` follows the store until someone types",
  () => {
    const field = () => {
      const root = document.body.appendChild(document.createElement("div"));
      const show = (value: unknown) =>
        render(root, html`<input value=${value} />`);
      show("one");
      return { show, input: root.querySelector("input")! };
    };
    it("keeps typed text, and follows again once the store has it", () => {
      const { show, input } = field();
      input.value = "mine";
      show("theirs");
      expect(input.value).toBe("mine");
      show("mine");
      show("later");
      expect(input.value).toBe("later");
    });
    it("known gap: a save that changes the text (trim) needs reset()", () => {
      const { show, input } = field();
      input.value = "mine ";
      show("mine");
      show("later");
      expect(input.value).toBe("mine ");
    });
  },
);
