/**
 * Optional `jods/element` helper — counter + shared summary + shadowed twin.
 *
 * Run in a browser (or any DOM environment) after building:
 *   import from "../dist/index.js" and "../dist/element.js"
 */
import { store, computed } from "../dist/index.js";
import { JodsElement, define } from "../dist/element.js";

const counter = store({ count: 0 });
counter.double = computed(() => counter.count * 2);

class XCounter extends JodsElement {
  store = counter;
  declare b: HTMLElement;
  declare small: HTMLElement;

  build(root: ParentNode) {
    const dec = document.createElement("button");
    const inc = document.createElement("button");
    dec.textContent = "-";
    inc.textContent = "+";
    dec.onclick = () => counter.count--;
    inc.onclick = () => counter.count++;
    this.b = document.createElement("b");
    this.small = document.createElement("small");
    root.append(dec, this.b, inc, this.small);
  }

  render() {
    this.b.textContent = String(counter.count);
    this.small.textContent = ` double: ${counter.double}`;
  }
}

class ShadowCounter extends JodsElement {
  static shadow = true;
  store = counter;
  declare b: HTMLElement;

  build(root: ParentNode) {
    const style = document.createElement("style");
    style.textContent = `b { font: 600 1.2rem system-ui; }`;
    const inc = document.createElement("button");
    inc.textContent = "+";
    inc.onclick = () => counter.count++;
    this.b = document.createElement("b");
    root.append(style, inc, this.b);
  }

  render() {
    this.b.textContent = String(counter.count);
  }
}

class CounterSummary extends JodsElement {
  store = counter;
  render() {
    this.textContent = `summary: ${counter.count}`;
  }
}

define("x-counter", XCounter);
define("shadow-counter", ShadowCounter);
define("counter-summary", CounterSummary);

document.body.append(new XCounter(), new ShadowCounter(), new CounterSummary());
