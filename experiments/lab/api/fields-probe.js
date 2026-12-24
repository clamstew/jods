// What goes wrong with "a class field is state"?
import { Component, html } from "lib";
const tick = () => new Promise((r) => setTimeout(r, 20));
window.result = (async () => {
  const out = {};
  const taken = new Set(); for (let p = HTMLElement.prototype; p && p !== Object.prototype; p = Object.getPrototypeOf(p)) Object.getOwnPropertyNames(p).forEach((n) => taken.add(n));
  const words = "title text label name value items item todos todo rows list count open hidden selected select remove add edit toggle filter search query user users id status state store data error loading children parent parentElement style theme lang dir translate animate focus blur click submit reset closest matches before after append prepend replaceWith contains normalize prefix slot part role draggable update render root signal attributes scroll nonce autofocus popover dataset isOpen page tags tag notes done date order total messages draft editing cards columns column".split(" ");
  out.takenNames = taken.size; out.takenAppWords = words.filter((w) => taken.has(w));
  out.libraryWords = words.filter((w) => !taken.has(w) && w in Component.prototype);
  const early = document.createElement("x-early"); early.count = 5; document.body.append(early);
  class Early extends Component { count = 0; render() { return html`<b>${this.count}</b>`; } } Early.define("x-early");
  out.propertySetBeforeUpgrade = early.textContent + " (set to 5)";
  document.body.insertAdjacentHTML("beforeend", `<x-attr count="7"></x-attr>`);
  class Attr extends Component { count = 0; render() { return html`<b>${this.count}</b>`; } } Attr.define("x-attr");
  out.attribute = document.querySelector("x-attr").textContent + " (count=\"7\" in the page)";
  class Late extends Component { a = 1; onconnect() { this.b = 1; } render() { return html`<b>${this.a} ${this.b}</b>`; } } Late.define("x-late");
  const late = document.createElement("x-late"); document.body.append(late); await tick(); late.b = 2; await tick();
  out.fieldAddedLater = late.textContent + " (b is 2)";
  class Things extends Component { seen = new Set(); when = new Date(0); node = document.createElement("i"); render() { return html`<b>${this.seen.size}</b>${this.when.getTime()}${this.node}`; } } Things.define("x-things");
  try { const el = document.createElement("x-things"); document.body.append(el); el.seen.add(1); await tick(); out.setInField = el.querySelector("b")?.textContent + " (Set has 1)"; } catch (e) { out.setInField = e.message; }
  class Priv extends Component { #n = 0; plus() { this.#n++; } render() { return html`<b>${this.#n}</b>`; } } Priv.define("x-priv");
  const priv = document.createElement("x-priv"); document.body.append(priv); priv.plus(); await tick(); out.privateField = priv.textContent + " (#n is 1)";
  return out;
})();
