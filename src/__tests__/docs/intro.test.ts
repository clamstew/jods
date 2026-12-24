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
  const add = () => stash.acorns.push("oak");
  class AcornStash extends JodsElement {
    render() {
      return html`
        <p>
          ${stash.acorns.length}
          of ${stash.goal}
        </p>
        <button @click=${add}>
          Add an acorn
        </button>
      `;
    }
  }
  AcornStash.define("acorn-stash");
  const el = document.createElement("acorn-stash");
  document.body.append(el);
  const text = () => el.querySelector("p")!.textContent!.trim().replace(/\s+/g, " ");
  expect(text()).toBe("0 of 3");

  stash.missing = computed(() => stash.goal - stash.acorns.length);
  expect(stash.missing).toBe(3);
  el.querySelector("button")!.click();
  expect(stash.missing).toBe(2);
  await Promise.resolve();
  expect(text()).toBe("1 of 3");
  expect(json(stash)).toEqual({ acorns: ["oak"], goal: 3, missing: 2 });
  el.remove();

  const log = vi.fn();
  onUpdate(stash, () => log(stash.missing));
  persist(stash, "stash");
  const stashHistory = history(stash);
  stash.goal = 10;
  expect(log.mock.calls.flat()).toEqual([2, 9]);
  stashHistory.back();
  expect(stash.goal).toBe(3);
});

// docs/docs/dynamics-system.md
it("the page about the idea works as written", async () => {
  const stash: any = store({ acorns: 0, goal: 10 });
  stash.missing = computed(() => Math.max(0, stash.goal - stash.acorns));
  stash.full = computed(() => stash.missing === 0);
  class IdeaStash extends JodsElement {
    render() {
      return html`<p>${stash.full ? "Full!" : `${stash.missing} to go`}</p>`;
    }
  }
  IdeaStash.define("idea-stash");
  const el = document.createElement("idea-stash");
  document.body.append(el);
  onUpdate(stash, () => {
    document.title = stash.full ? "Full!" : "Gathering";
  });
  expect([el.textContent, document.title]).toEqual(["10 to go", "Gathering"]);
  stash.acorns = 10;
  await Promise.resolve();
  expect([stash.missing, el.textContent, document.title]).toEqual([0, "Full!", "Full!"]);
  el.remove();
});
