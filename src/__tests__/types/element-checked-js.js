// @ts-check
// Only for `pnpm type-check`: JodsElement in JavaScript with checked types.
import { JodsElement } from "../../element";

export class Plain extends JodsElement {
  onconnect() {
    this.update();
  }
}
Plain.define("checked-js-plain");

/** @extends {JodsElement<typeof Typed.props>} */
export class Typed extends JodsElement {
  static props = { size: 40 };
  /** @param {Typed} props */
  render({ size }) {
    this.textContent = size.toFixed();
  }
}
new Typed().size = 64;
// @ts-expect-error size is a number
new Typed().size = "64";
