import { store } from "jods";
import { batch } from "jods/batch";
import { html, render } from "jods/html";
import { parts } from "../data/parts";

const GROUPS = ["Screws", "Nuts", "Hooks", "Hinges"];

// Lower-case names, made once, so that each search does not lower-case 4800 names again.
const lowerNames = parts.map(p => p.name.toLowerCase());

/**
 * The state of the page. `changes` holds only the parts whose price is not the one
 * from the data: part id -> price in cents. A part is in it only while it is changed.
 */
const app = store({
  query: "",
  group: "All",
  onlyChanged: false,
  changes: {} as Partial<Record<string, number>>,
});

// ---- Numbers -----------------------------------------------------------

/** Rounds to a whole number, half up. The toFixed removes tiny floating point errors first. */
function roundCents(x: number): number {
  return Math.round(Number(x.toFixed(6)));
}

/** Text in dollars, such as "3.20", to cents. Null if it is not a number above 0. */
function parseDollars(text: string): number | null {
  const t = text.trim();
  if (!/^(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const cents = roundCents(Number(t) * 100);
  return cents > 0 ? cents : null;
}

/** Text such as "10" or "-2.5" to a number. Null if it is not a number. */
function parsePercent(text: string): number | null {
  const t = text.trim();
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  return Number(t);
}

function fmt(cents: number): string {
  return (cents / 100).toFixed(2);
}

// ---- Prices ------------------------------------------------------------

/** The price that a part has now, in cents. */
function priceOf(i: number): number {
  const changed = app.changes[parts[i].id];
  return changed === undefined ? parts[i].price : changed;
}

/** Sets the price of a part. A price equal to the data price means not changed. */
function setPrice(i: number, cents: number): void {
  const id = parts[i].id;
  const was = app.changes[id];
  if (cents === parts[i].price) {
    if (was !== undefined) delete app.changes[id];
  } else if (was !== cents) {
    app.changes[id] = cents;
  }
}

function resetOne(i: number): void {
  delete app.changes[parts[i].id];
}

/** Reads the field, sets the new price if it is valid, and shows the price that counts now. */
function commitPrice(i: number, input: HTMLInputElement): void {
  const cents = parseDollars(input.value);
  if (cents !== null) setPrice(i, cents);
  input.value = fmt(priceOf(i));
}

// ---- Finding -----------------------------------------------------------

/** The indexes of the parts that are found now, in the order of the data. */
function found(): number[] {
  const words = app.query.toLowerCase().split(/\s+/).filter(w => w !== "");
  const out: number[] = [];
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (app.group !== "All" && p.group !== app.group) continue;
    if (app.onlyChanged && app.changes[p.id] === undefined) continue;
    const name = lowerNames[i];
    if (words.every(w => name.includes(w))) out.push(i);
  }
  return out;
}

/** After a change of search, group or checkbox the list starts at the top again. */
function scrollToTop(): void {
  document.querySelector<HTMLElement>("#parts")!.scrollTop = 0;
}

// ---- Many prices -------------------------------------------------------

function changePrices(): void {
  const pct = parsePercent(document.querySelector<HTMLInputElement>("#percent")!.value);
  if (pct === null) return;
  const list = found();
  batch(app, () => {
    for (const i of list) {
      // Never below one cent, so that a price stays above 0.
      setPrice(i, Math.max(1, roundCents((priceOf(i) * (100 + pct)) / 100)));
    }
  });
}

function resetAll(): void {
  app.changes = {};
}

// ---- Drawing -----------------------------------------------------------

function row(i: number) {
  const p = parts[i];
  const price = priceOf(i);
  const changed = price !== p.price;
  return html`<li role="listitem" key=${p.id}>
    <span class="name">${p.name}</span>
    <span class="group">${p.group}</span>
    <label>Price <input class="price" .value=${fmt(price)}
      @keydown=${(e) => { if ((e as KeyboardEvent).key === "Enter") commitPrice(i, e.target); }}
      @blur=${(e) => commitPrice(i, e.target)} /></label>
    ${changed ? html`<span class="was">was $${fmt(p.price)}</span> <button @click=${() => resetOne(i)}>Reset</button>` : null}
  </li>`;
}

function view() {
  const list = found();
  const changedCount = Object.keys(app.changes).length;
  return html`
    <h1>Prices of a hardware store</h1>
    <div class="controls">
      <label>Search <input type="search" .value=${app.query}
        @input=${(e) => { app.query = e.target.value; scrollToTop(); }} /></label>
      <label>Group <select .value=${app.group}
        @change=${(e) => { app.group = e.target.value; scrollToTop(); }}>
        <option value="All">All</option>
        ${GROUPS.map(g => html`<option value=${g}>${g}</option>`)}
      </select></label>
      <label><input type="checkbox" .checked=${app.onlyChanged}
        @change=${(e) => { app.onlyChanged = e.target.checked; scrollToTop(); }} /> Only changed</label>
    </div>
    <div class="controls">
      <label>Percent <input id="percent" inputmode="decimal" /></label>
      <button @click=${changePrices}>Change prices</button>
      <button @click=${resetAll}>Reset all</button>
    </div>
    <p>Found: ${list.length}</p>
    <p>Changed: ${changedCount}</p>
    <ul id="parts" role="list" aria-label="Parts" tabindex="0">
      ${list.map(i => row(i))}
    </ul>
  `;
}

const root = document.querySelector<HTMLElement>("#app")!;
app.subscribe(() => render(root, view()));
