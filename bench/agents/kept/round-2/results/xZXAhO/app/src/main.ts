import { store } from "jods";
import { html, render } from "jods/html";
import { parts } from "../data/parts";

// Prices as they are now, in cents. Index = index in `parts`.
// A part is changed when its price here is not the one from the data.
const prices: number[] = parts.map((p) => p.price);
const names = parts.map((p) => p.name.toLowerCase());

// Everything the screen shows that is not a price. Each change makes jods draw again.
const ui = store({
  search: "",
  group: "All",
  onlyChanged: false,
  status: "",
  version: 0, // counts price changes, so that the list is drawn again
});

const app = document.querySelector<HTMLElement>("#app")!;

/** Parts that are found now: search, group and "only changed" together. */
function filtered(): number[] {
  const words = ui.search.toLowerCase().split(/\s+/).filter((w) => w !== "");
  const found: number[] = [];
  for (let i = 0; i < parts.length; i++) {
    if (ui.group !== "All" && parts[i].group !== ui.group) continue;
    if (ui.onlyChanged && prices[i] === parts[i].price) continue;
    if (words.every((w) => names[i].includes(w))) found.push(i);
  }
  return found;
}

function dollars(cents: number): string {
  return (cents / 100).toFixed(2);
}

/** A price in dollars as typed, such as `3.20`, to cents. Null if it is not a number above 0. */
function parsePrice(text: string): number | null {
  const t = text.trim();
  if (!/^(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const cents = Math.round(Number(t) * 100);
  if (cents <= 0 || !Number.isSafeInteger(cents)) return null;
  return cents;
}

function changed(): void {
  ui.version++;
}

/** The list starts at the top again. */
function scrollToTop(): void {
  const list = document.querySelector<HTMLElement>("#parts");
  if (list) list.scrollTop = 0;
}

/** Blur or Enter in a price field: a valid price is kept, anything else shows the old price again. */
function commitPrice(i: number, input: HTMLInputElement): void {
  const cents = parsePrice(input.value);
  if (cents !== null && cents !== prices[i]) {
    prices[i] = cents;
    changed();
  }
  input.value = dollars(prices[i]);
}

function resetPrice(i: number): void {
  prices[i] = parts[i].price;
  changed();
}

function resetAll(): void {
  for (let i = 0; i < parts.length; i++) prices[i] = parts[i].price;
  ui.status = "";
  changed();
}

function changePrices(): void {
  const field = document.querySelector<HTMLInputElement>("#percent")!;
  const text = field.value.trim();
  if (text === "") return;
  const percent = Number(text);
  if (!Number.isFinite(percent) || percent <= -100) {
    ui.status = "Percent must be a number above -100.";
    return;
  }
  const found = filtered();
  // Compute everything first, so that a failure changes nothing.
  // A price never goes below 1 cent.
  const next = found.map((i) => Math.max(1, Math.round((prices[i] * (100 + percent)) / 100)));
  if (next.some((c) => !Number.isSafeInteger(c))) {
    ui.status = "These prices are too large.";
    return;
  }
  found.forEach((i, k) => (prices[i] = next[k]));
  ui.status = "";
  changed();
}

function row(i: number) {
  const p = parts[i];
  const isChanged = prices[i] !== p.price;
  return html`<li key=${p.id}>
    <span class="name">${p.name}</span>
    <span class="group">${p.group}</span>
    <input
      class="price"
      type="text"
      inputmode="decimal"
      aria-label="Price"
      .value=${dollars(prices[i])}
      @keydown=${(e) => {
        if (e.key === "Enter") commitPrice(i, e.target);
      }}
      @blur=${(e) => commitPrice(i, e.target)}
    />
    ${isChanged ? html`<span class="was">was $${dollars(p.price)}</span>` : null}
    ${isChanged ? html`<button @click=${() => resetPrice(i)}>Reset</button>` : null}
  </li>`;
}

function draw(): void {
  const found = filtered();
  let changedCount = 0;
  for (let i = 0; i < parts.length; i++) if (prices[i] !== parts[i].price) changedCount++;

  render(
    app,
    html`
      <h1>Prices of a hardware store</h1>
      <div class="bar">
        <label for="search">Search</label>
        <input
          id="search"
          type="search"
          .value=${ui.search}
          @input=${(e) => {
            ui.search = e.target.value;
            scrollToTop();
          }}
        />
        <label for="group">Group</label>
        <select
          id="group"
          .value=${ui.group}
          @change=${(e) => {
            ui.group = e.target.value;
            scrollToTop();
          }}
        >
          <option>All</option>
          <option>Screws</option>
          <option>Nuts</option>
          <option>Hooks</option>
          <option>Hinges</option>
        </select>
        <label>
          <input
            type="checkbox"
            .checked=${ui.onlyChanged}
            @change=${(e) => {
              ui.onlyChanged = e.target.checked;
              scrollToTop();
            }}
          />
          Only changed
        </label>
      </div>
      <div class="bar">
        <label for="percent">Percent</label>
        <input id="percent" type="number" step="any" />
        <button @click=${changePrices}>Change prices</button>
        <button @click=${resetAll}>Reset all</button>
      </div>
      <p>Found: ${found.length}</p>
      <p>Changed: ${changedCount}</p>
      <p role="status">${ui.status}</p>
      <ul id="parts" class="parts" role="list" aria-label="Parts">
        ${found.map((i) => row(i))}
      </ul>
    `,
  );
}

ui.subscribe(draw);
