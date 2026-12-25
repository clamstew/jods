import { store } from "jods";
import { html, render } from "jods/html";
import { parts, type Part } from "../data/parts";

// Prices are in cents. `prices` holds only the parts whose price is not the one from the data.
const state = store({
  query: "",
  group: "All",
  onlyChanged: false,
  prices: {} as Record<string, number>,
});

const groupNames = ["All", "Screws", "Nuts", "Hooks", "Hinges"];
const lowerNames = parts.map(p => p.name.toLowerCase());
// The percent field is kept outside the store, so typing in it does not redraw the list.
let percentText = "";

const app = document.querySelector<HTMLElement>("#app")!;

function changedPrice(id: string): number | undefined {
  return state.prices[id];
}

function priceOf(p: Part): number {
  return changedPrice(p.id) ?? p.price;
}

function formatMoney(cents: number): string {
  return (cents / 100).toFixed(2);
}

/** Returns the price in cents, or null if the text is not a number above 0. */
function parseMoney(text: string): number | null {
  const t = text.trim();
  if (!/^(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const cents = Math.round(Number(t) * 100);
  return cents > 0 ? cents : null;
}

/** All parts that the search, the group and the checkbox let through, in the order of the data. */
function findParts(): Part[] {
  const words = state.query.toLowerCase().split(/\s+/).filter(w => w !== "");
  const found: Part[] = [];
  parts.forEach((p, i) => {
    if (state.group !== "All" && p.group !== state.group) return;
    if (state.onlyChanged && changedPrice(p.id) === undefined) return;
    const name = lowerNames[i];
    if (words.every(w => name.includes(w))) found.push(p);
  });
  return found;
}

function scrollToTop() {
  const list = document.querySelector<HTMLElement>("#parts");
  if (list) list.scrollTop = 0;
}

/** Sets new prices in one write. A price equal to the one from the data is removed from `prices`. */
function applyPrices(changes: [Part, number][]) {
  const next: Record<string, number> = { ...state.prices };
  for (const [p, cents] of changes) {
    if (cents === p.price) delete next[p.id];
    else next[p.id] = cents;
  }
  state.prices = next;
}

function commitPrice(p: Part, input: HTMLInputElement) {
  const cents = parseMoney(input.value);
  if (cents !== null) applyPrices([[p, cents]]);
  // Shows the price in use, also when the typed text was not accepted.
  input.value = formatMoney(priceOf(p));
}

function resetOne(p: Part) {
  applyPrices([[p, p.price]]);
}

function resetAll() {
  state.prices = {};
}

function changeAll() {
  const t = percentText.trim();
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(t)) return;
  const percent = Number(t);
  if (percent <= -100) return;
  const changes: [Part, number][] = [];
  for (const p of findParts()) {
    // toFixed removes floating point noise before rounding to the cent.
    const exact = (priceOf(p) * (100 + percent)) / 100;
    const cents = Math.round(Number(exact.toFixed(6)));
    if (cents >= 1) changes.push([p, cents]);
  }
  applyPrices(changes);
}

function view() {
  const found = findParts();
  const changedCount = Object.keys(state.prices).length;

  return html`
    <h1>Prices of a hardware store</h1>

    <div class="controls">
      <label for="search">Search</label>
      <input
        id="search"
        type="search"
        .value=${state.query}
        @input=${(e: any) => {
          state.query = e.target.value;
          scrollToTop();
        }}
      />

      <label for="group">Group</label>
      <select
        id="group"
        @change=${(e: any) => {
          state.group = e.target.value;
          scrollToTop();
        }}
      >
        ${groupNames.map(g => html`<option value=${g} .selected=${g === state.group}>${g}</option>`)}
      </select>

      <input
        id="only"
        type="checkbox"
        .checked=${state.onlyChanged}
        @change=${(e: any) => {
          state.onlyChanged = e.target.checked;
          scrollToTop();
        }}
      />
      <label for="only">Only changed</label>
    </div>

    <div class="controls">
      <label for="percent">Percent</label>
      <input
        id="percent"
        type="number"
        step="any"
        .value=${percentText}
        @input=${(e: any) => {
          percentText = e.target.value;
        }}
      />
      <button type="button" @click=${changeAll}>Change prices</button>
      <button type="button" @click=${resetAll}>Reset all</button>
    </div>

    <p>Found: ${found.length}</p>
    <p>Changed: ${changedCount}</p>

    <ul id="parts" role="list">
      ${found.map(p => {
        const changed = changedPrice(p.id);
        return html`<li key=${p.id} role="listitem" class="part">
          <span class="name">${p.name}</span>
          <span class="group">${p.group}</span>
          <input
            type="text"
            aria-label="Price"
            .value=${formatMoney(changed ?? p.price)}
            @change=${(e: any) => commitPrice(p, e.target)}
            @keydown=${(e: any) => {
              if (e.key === "Enter") commitPrice(p, e.target);
            }}
          />
          ${changed !== undefined
            ? html`<span class="was">was $${formatMoney(p.price)}</span>
                <button type="button" @click=${() => resetOne(p)}>Reset</button>`
            : null}
        </li>`;
      })}
    </ul>
  `;
}

function draw() {
  render(app, view());
}

// Runs draw() once now, and again after each change of the store.
state.subscribe(draw);
