// src/components/acorn-counter.ts
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import {
  acorns,
  status,
  addAcorn,
  removeAcorn,
  resetAcorns,
} from "../stores/acorns";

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
        <button @click=${removeAcorn}>
          Remove
        </button>
        <button @click=${addAcorn}>
          Add
        </button>
        <button @click=${resetAcorns}>
          Reset
        </button>
      </div>
    `;
  }
}

AcornCounter.define("acorn-counter");
