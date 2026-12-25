import { store } from "jods";
import { html, render } from "jods/html";
import { parts, type Part } from "../data/parts";

/** Height of one part in the list in pixels. Must match `#parts li` in style.css. */
const ROW = 44;
/** Rows drawn above the first visible row. */
const BUFFER = 20;
/** Rows drawn in total, so the list can show a tall window. */
const VIEW = 80;

const GROUPS = ["All", "Screws", "Nuts", "Hooks", "Hinges"];

/** Lower case names, so that the search does not do it again for every part. */
const lowerNames = parts.map(part => part.name.toLowerCase());

const app = store({
  query: "",
  group: "All",
  onlyChanged: false,
  percent: "",
  /** Only the parts whose price is changed: part id -> price in cents. */
  prices: {} as Record<string, number>,
  /** Index in the found parts of the first row that is drawn. */
  first: 0,
});

function priceOf(part: Part, prices: Record<string, number>): number {
  return prices[part.id] ?? part.price;
}

/** A price in cents from the owner's text, such as `3.20`, or null when it is not above 0. */
function parsePrice(text: string): number | null {
  const s = text.trim().replace(/^\$\s*/, "");
  if (!/^(\d+(\.\d*)?|\.\d+)$/.test(s)) return null;
  const cents = Math.round(Number(s) * 100);
  return Number.isSafeInteger(cents) && cents > 0 ? cents : null;
}

function dollars(cents: number): string {
  return (cents / 100).toFixed(2);
}

/** Indexes in `parts` of all parts that are found now, in the order of the data. */
function foundIndexes(): number[] {
  const terms = app.query.toLowerCase().split(/\s+/).filter(term => term !== "");
  const group = app.group;
  const onlyChanged = app.onlyChanged;
  const prices = app.prices;
  const found: number[] = [];
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (group !== "All" && part.group !== group) continue;
    if (onlyChanged && prices[part.id] === undefined) continue;
    const name = lowerNames[i];
    if (terms.every(term => name.includes(term))) found.push(i);
  }
  return found;
}

/** Sets a price in a copy of the changes. The price from the data is not a change. */
function setInChanges(changes: Record<string, number>, part: Part, cents: number): void {
  if (cents === part.price) delete changes[part.id];
  else changes[part.id] = cents;
}

function commitPrice(input: HTMLInputElement, part: Part): void {
  const cents = parsePrice(input.value);
  if (cents !== null && cents !== priceOf(part, app.prices)) {
    const next = { ...app.prices };
    setInChanges(next, part, cents);
    app.prices = next;
  }
  // A text that is not a price shows the price from before again.
  input.value = dollars(priceOf(part, app.prices));
}

function changeAllPrices(): void {
  const raw = app.percent.trim();
  if (raw === "") return;
  const percent = Number(raw);
  if (!(percent > -100 && percent < 1e6)) return;
  const next = { ...app.prices };
  for (const i of foundIndexes()) {
    const part = parts[i];
    const cents = Math.max(1, Math.round((priceOf(part, next) * (100 + percent)) / 100));
    setInChanges(next, part, cents);
  }
  app.prices = next;
}

function resetPart(id: string): void {
  if (app.prices[id] === undefined) return;
  const next = { ...app.prices };
  delete next[id];
  app.prices = next;
}

function resetAll(): void {
  app.prices = {};
}

/** A change of the search, the group or the checkbox: the list starts at the top again. */
function filterChanged(patch: Partial<{ query: string; group: string; onlyChanged: boolean }>): void {
  const list = document.querySelector<HTMLElement>("#parts");
  if (list) list.scrollTop = 0;
  app.setState({ ...patch, first: 0 });
}

function onScroll(list: HTMLElement): void {
  const first = Math.max(0, Math.floor(list.scrollTop / ROW) - BUFFER);
  if (first !== app.first) app.first = first;
}

function row(part: Part) {
  const prices = app.prices;
  const cents = priceOf(part, prices);
  const changed = prices[part.id] !== undefined;
  return html`<li key=${part.id}>
    <span class="name">${part.name}</span>
    <span class="group">${part.group}</span>
    <input
      aria-label="Price"
      type="text"
      inputmode="decimal"
      .value=${dollars(cents)}
      @keydown=${(e: any) => { if (e.key === "Enter") commitPrice(e.target, part); }}
      @blur=${(e: any) => commitPrice(e.target, part)}
    />
    ${changed && html`<span class="was">was $${dollars(part.price)}</span>`}
    ${changed && html`<button type="button" @click=${() => resetPart(part.id)}>Reset</button>`}
  </li>`;
}

function view() {
  const found = foundIndexes();
  const total = found.length;
  const start = Math.min(app.first, Math.max(0, total - VIEW));
  const end = Math.min(total, start + VIEW);
  const changedCount = Object.keys(app.prices).length;

  return html`
    <h1>Prices of a hardware store</h1>
    <div class="bar">
      <label for="search">Search</label>
      <input id="search" type="text" .value=${app.query}
        @input=${(e: any) => filterChanged({ query: e.target.value })} />

      <label for="group">Group</label>
      <select id="group" @change=${(e: any) => filterChanged({ group: e.target.value })}>
        ${GROUPS.map(g => html`<option value=${g} ?selected=${app.group === g}>${g}</option>`)}
      </select>

      <input id="only" type="checkbox" .checked=${app.onlyChanged}
        @change=${(e: any) => filterChanged({ onlyChanged: e.target.checked })} />
      <label for="only">Only changed</label>
    </div>
    <div class="bar">
      <label for="percent">Percent</label>
      <input id="percent" type="number" step="any" .value=${app.percent}
        @input=${(e: any) => { app.percent = e.target.value; }} />
      <button type="button" @click=${changeAllPrices}>Change prices</button>
      <button type="button" @click=${resetAll}>Reset all</button>
    </div>
    <p>Found: ${total}</p>
    <p>Changed: ${changedCount}</p>
    <ul id="parts" role="list" aria-label="Parts" tabindex="0"
      style=${`padding-top: ${start * ROW}px; padding-bottom: ${(total - end) * ROW}px`}
      @scroll=${(e: any) => onScroll(e.currentTarget)}>
      ${found.slice(start, end).map(i => row(parts[i]))}
    </ul>
  `;
}

const root = document.querySelector<HTMLElement>("#app")!;
app.subscribe(() => render(root, view()));
