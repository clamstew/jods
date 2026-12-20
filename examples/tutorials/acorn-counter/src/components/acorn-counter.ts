// src/components/acorn-counter.ts
import { JodsElement, define } from "jods/element";
import { h } from "jods/h";
import {
  acorns,
  status,
  addAcorn,
  removeAcorn,
  resetAcorns,
} from "../stores/acorns";

class AcornCounter extends JodsElement {
  store = acorns;

  declare countEl: HTMLElement;
  declare statusEl: HTMLElement;

  build(root: ParentNode) {
    this.countEl = h("p", { class: "count" });
    this.statusEl = h("p", { class: "status" });

    root.append(
      this.countEl,
      this.statusEl,
      h(
        "div",
        { class: "row" },
        h("button", { type: "button", onclick: () => removeAcorn() }, "Remove"),
        h("button", { type: "button", onclick: () => addAcorn() }, "Add"),
        h(
          "button",
          {
            type: "button",
            class: "secondary",
            onclick: () => resetAcorns(),
          },
          "Reset"
        )
      )
    );
  }

  render() {
    this.countEl.textContent = `${acorns.count} / ${acorns.goal} acorns`;
    this.statusEl.textContent = status();
  }
}

define("acorn-counter", AcornCounter);
