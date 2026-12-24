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
          ?disabled=${count === 0}
          @click=${() => acorns.count--}
        >
          Remove
        </button>
        <button
          ?disabled=${count === goal}
          @click=${() => acorns.count++}
        >
          Add
        </button>
        <button
          @click=${() => (acorns.count = 0)}
        >
          Reset
        </button>
      </div>
    `;
  }
}

AcornCounter.define("acorn-counter");
