import { computed, store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { parts } from "../data/parts";

// Only a window of the list is in the page. ROW must match the height of
// `#parts li` in style.css.
const ROW = 44; // px
const COUNT = 160; // rows in the page at most
const MARGIN = 40; // rows kept above the visible part when the window moves
const EDGE = 5; // move the window when the visible part gets this close to its edge

type Item = {
  id: string;
  name: string;
  lname: string; // name in lower case, for the search
  group: string;
  base: number; // price from the data, in cents
  price: number; // price now, in cents
};

const items: Item[] = parts.map(p => ({
  id: p.id,
  name: p.name,
  lname: p.name.toLowerCase(),
  group: p.group,
  base: p.price,
  price: p.price,
}));

const app = store({
  items,
  query: "",
  group: "All",
  onlyChanged: false,
  percent: "",
  first: 0, // index of the first part in the page
  found: computed((): Item[] => {
    const words = app.query.toLowerCase().split(/\s+/).filter(w => w !== "");
    const group = app.group;
    return app.items.filter(
      item =>
        (group === "All" || item.group === group) &&
        (!app.onlyChanged || item.price !== item.base) &&
        words.every(w => item.lname.includes(w))
    );
  }),
  changedCount: computed((): number => app.items.filter(item => item.price !== item.base).length),
});

function fmt(cents: number): string {
  return (cents / 100).toFixed(2);
}

/** The first index to show, kept inside the list. */
function windowStart(n: number): number {
  return Math.max(0, Math.min(app.first, n - COUNT));
}

/** Moves the window when the visible part of the list gets near its edge. */
function recenter(): void {
  const ul = document.getElementById("parts");
  if (!ul) return;
  const n = app.found.length;
  const first = windowStart(n);
  const top = Math.floor(ul.scrollTop / ROW);
  const vis = Math.ceil(ul.clientHeight / ROW) + 1;
  const late = first > 0 && top < first + EDGE;
  const early = first + COUNT < n && top + vis > first + COUNT - EDGE;
  if (!late && !early) return;
  const next = Math.max(0, Math.min(top - MARGIN, n - COUNT));
  if (next === first) return;
  // Leaving the field first makes it count its typed price. Otherwise the
  // render would put the old price back into it.
  const active = document.activeElement;
  if (active instanceof HTMLElement && ul.contains(active)) active.blur();
  app.first = next;
}

/** The list starts at the top again. */
function resetScroll(): void {
  app.first = 0;
  const ul = document.getElementById("parts");
  if (ul) ul.scrollTop = 0;
}

/** Reads a typed price. Anything that is not a number above 0 is dropped. */
function commitPrice(item: Item, input: HTMLInputElement): void {
  const text = input.value.trim();
  if (/^(\d+\.?\d*|\.\d+)$/.test(text)) {
    const cents = Math.round(Number(text) * 100);
    if (Number.isSafeInteger(cents) && cents > 0) item.price = cents;
  }
  input.value = fmt(item.price);
}

function changePrices(): void {
  const text = app.percent.trim();
  if (text === "") return;
  const percent = Number(text);
  if (!Number.isFinite(percent)) return;
  // A part that would go to 0 or below is left as it is.
  for (const item of [...app.found]) {
    const next = Math.round((item.price * (100 + percent)) / 100);
    if (Number.isSafeInteger(next) && next > 0) item.price = next;
  }
}

function resetAll(): void {
  for (const item of app.items) {
    if (item.price !== item.base) item.price = item.base;
  }
}

class PartsApp extends JodsElement {
  onrender() {
    recenter();
  }

  render() {
    const list = app.found;
    const n = list.length;
    const start = windowStart(n);
    const end = Math.min(n, start + COUNT);
    const shown = list.slice(start, end);

    return html`
      <h1>Prices of a hardware store</h1>
      <div class="bar">
        <label>Search <input type="search" .value=${app.query} @input=${e => { app.query = e.target.value; resetScroll(); }} /></label>
        <label>Group
          <select .value=${app.group} @change=${e => { app.group = e.target.value; resetScroll(); }}>
            <option>All</option>
            <option>Screws</option>
            <option>Nuts</option>
            <option>Hooks</option>
            <option>Hinges</option>
          </select>
        </label>
        <label><input type="checkbox" .checked=${app.onlyChanged} @change=${e => { app.onlyChanged = e.target.checked; resetScroll(); }} /> Only changed</label>
      </div>
      <p>Found: ${n}</p>
      <div class="bar">
        <label>Percent <input type="number" step="any" @input=${e => { app.percent = e.target.value; }} /></label>
        <button @click=${changePrices}>Change prices</button>
        <button @click=${resetAll}>Reset all</button>
      </div>
      <p>Changed: ${app.changedCount}</p>
      <ul id="parts" role="list" aria-label="Parts" style=${`padding-top:${start * ROW}px;padding-bottom:${(n - end) * ROW}px`} @scroll=${recenter}>
        ${shown.map(item => {
          const changed = item.price !== item.base;
          return html`<li key=${item.id} role="listitem">
            <span class="name">${item.name}</span>
            <span class="group">${item.group}</span>
            <input type="text" inputmode="decimal" aria-label="Price" .value=${fmt(item.price)} @change=${e => commitPrice(item, e.target)} />
            ${changed ? html`<span class="was">was $${fmt(item.base)}</span>` : null}
            ${changed ? html`<button @click=${() => { item.price = item.base; }}>Reset</button>` : null}
          </li>`;
        })}
      </ul>
    `;
  }
}

PartsApp.define("parts-app");
window.addEventListener("resize", recenter);
document.querySelector<HTMLDivElement>("#app")!.innerHTML = "<parts-app></parts-app>";
