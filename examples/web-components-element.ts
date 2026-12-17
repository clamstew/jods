/**
 * Optional `jods/element` helper — counter + shared summary.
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
  built = false;

  onconnect() {
    if (this.built) return;
    this.built = true;
    this.innerHTML =
      '<button data-dec>-</button> <b></b> <button data-inc>+</button> <small></small>';
    this.onclick = (e) => {
      const t = e.target as HTMLElement;
      if (t?.dataset?.inc !== undefined) counter.count++;
      if (t?.dataset?.dec !== undefined) counter.count--;
    };
  }

  render() {
    this.querySelector("b")!.textContent = String(counter.count);
    this.querySelector("small")!.textContent = `double: ${counter.double}`;
  }
}

class CounterSummary extends JodsElement {
  store = counter;
  render() {
    this.textContent = `summary: ${counter.count}`;
  }
}

define("x-counter", XCounter);
define("counter-summary", CounterSummary);

document.body.append(new XCounter(), new CounterSummary());
