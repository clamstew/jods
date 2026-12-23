import { beforeEach, expect, it, vi } from "vitest";
import { computed, json, onUpdate, store } from "../../index";
import { JodsElement } from "../../element";
import { history } from "../../history";
import { html } from "../../html";
import { persist } from "../../persist/local";

beforeEach(() => localStorage.clear());

// The examples in docs/docs/intro.md, in order.
it("the introduction works as written", async () => {
  const stash: any = store({ acorns: [] as string[], goal: 3 });
  stash.acorns.push("oak");
  stash.missing = computed(() => stash.goal - stash.acorns.length);
  expect(stash.missing).toBe(2);
  expect(json(stash)).toEqual({ acorns: ["oak"], goal: 3, missing: 2 });

  class AcornStash extends JodsElement {
    render() {
      return html`
        <p>${stash.missing} to go</p>
        <button @click=${() => stash.acorns.push("oak")}>Add an acorn</button>
      `;
    }
  }
  AcornStash.define("acorn-stash");
  const el = document.createElement("acorn-stash");
  document.body.append(el);
  expect(el.querySelector("p")!.textContent).toBe("2 to go");
  el.querySelector("button")!.click();
  await Promise.resolve();
  expect(el.querySelector("p")!.textContent).toBe("1 to go");
  el.remove();

  const log = vi.fn();
  onUpdate(stash, () => log(stash.missing));
  persist(stash, "stash");
  const undo = history(stash);
  stash.goal = 10;
  expect(log.mock.calls.flat()).toEqual([1, 8]);
  undo.back();
  expect(stash.goal).toBe(3);
});
