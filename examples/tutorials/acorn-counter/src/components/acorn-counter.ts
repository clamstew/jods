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
    return html`
      <p class="count">${acorns.count} / ${acorns.goal} acorns</p>
      <p class="status">${status()}</p>
      <div class="row">
        <button type="button" @click=${() => removeAcorn()}>Remove</button>
        <button type="button" @click=${() => addAcorn()}>Add</button>
        <button
          type="button"
          class="secondary"
          @click=${() => resetAcorns()}
        >
          Reset
        </button>
      </div>
    `;
  }
}

AcornCounter.define("acorn-counter");
