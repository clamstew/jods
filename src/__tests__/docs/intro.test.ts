import { beforeEach, expect, it, vi } from "vitest";
import { computed, json, onUpdate, store, flush } from "../../index";
import { JodsElement } from "../../element";
import { history } from "../../history";
import { html } from "../../html";
import { persist } from "../../persist/local";

beforeEach(() => localStorage.clear());

// The examples in docs/docs/intro.md, in order.
it("the introduction works as written", async () => {
  const stash: any = store({ acorns: 0, goal: 3 });
  class AcornStash extends JodsElement {
    render() {
      return html`
        <p>${stash.acorns} of ${stash.goal}</p>
        <button @click=${() => stash.acorns++}>
          Add an acorn
        </button>
      `;
    }
  }
  AcornStash.define("acorn-stash");
  const el = document.createElement("acorn-stash");
  document.body.append(el);
  flush();
  expect(el.querySelector("p")!.textContent).toBe("0 of 3");

  stash.missing = computed(() => stash.goal - stash.acorns);
  flush();
  expect(stash.missing).toBe(3);
  el.querySelector("button")!.click();
  flush();
  expect(stash.missing).toBe(2);
  await Promise.resolve();
  expect(el.querySelector("p")!.textContent).toBe("1 of 3");
  expect(json(stash)).toEqual({ acorns: 1, goal: 3, missing: 2 });
  el.remove();

  const log = vi.fn();
  onUpdate(stash, () => log(stash.missing));
  persist(stash, "stash");
  const stashHistory = history(stash);
  stash.goal = 10;
  flush();
  expect(log.mock.calls.flat()).toEqual([2, 9]);
  stashHistory.undo();
  flush();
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
