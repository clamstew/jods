// src/components/acorn-counter.ts
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { acorns, status } from "../stores/acorns";

class AcornCounter extends JodsElement {
  render() {
    const { count, goal } = acorns;
    return html`
      <p class="jar" aria-hidden="true">
        ${"🌰".repeat(count)}
      </p>
      <p class="count">${count} / ${goal}</p>
      <p class="status">${status()}</p>
      <div class="row">
        <button
          aria-label="Remove"
          ?disabled=${count === 0}
          @click=${() => acorns.count--}
        >
          −
        </button>
        <button
          aria-label="Add"
          ?disabled=${count === goal}
          @click=${() => acorns.count++}
        >
          +
        </button>
        <button
          aria-label="Reset"
          @click=${() => (acorns.count = 0)}
        >
          Reset
        </button>
      </div>
    `;
  }
}

AcornCounter.define("acorn-counter");
