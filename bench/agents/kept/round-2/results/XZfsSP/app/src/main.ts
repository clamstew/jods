import { store } from "jods";
import { html, render } from "jods/html";
import { parts } from "../data/parts";

type Item = {
  id: string;
  name: string;
  lower: string;
  group: string;
  /** Price from the data, in cents. */
  original: number;
  /** Current price, in cents. */
  price: number;
};

/** Height of one row in pixels. Must match `li.row` in style.css. */
const ROW = 40;
/** Most rows that are in the page at once. */
const WINDOW = 150;
/** Rows kept above the top of the view. */
const BUFFER = 30;

// Plain data, not in the store: 4800 rows would be slow to read through the store.
const items: Item[] = parts.map(p => ({
  id: p.id,
  name: p.name,
  lower: p.name.toLowerCase(),
  group: p.group,
  original: p.price,
  price: p.price,
}));

// What the owner chooses. `revision` goes up when prices change, so the page is drawn again.
const ui = store({ search: "", group: "All", onlyChanged: false, revision: 0 });

const app = document.querySelector<HTMLElement>("#app")!;

/** Rows that the page holds right now, and how many parts are found. */
let shown = { start: 0, end: 0, total: 0 };

const fmt = (cents: number): string => (cents / 100).toFixed(2);

/** "3.20" -> 320. Null if it is not a number above 0. */
function parsePrice(text: string): number | null {
  const t = text.trim();
  if (!/^(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const cents = Math.round(Number(t) * 100);
  return Number.isFinite(cents) && cents > 0 ? cents : null;
}

/** The parts that the search, the group and the checkbox let through. */
function matching(): Item[] {
  const words = ui.search.trim().toLowerCase().split(/\s+/).filter(w => w !== "");
  const group = ui.group;
  const onlyChanged = ui.onlyChanged;
  return items.filter(
    it =>
      (group === "All" || it.group === group) &&
      (!onlyChanged || it.price !== it.original) &&
      words.every(w => it.lower.includes(w))
  );
}

function view(rows: Item[], total: number, changed: number, start: number, end: number) {
  return html`
    <h1>Prices of a hardware store</h1>
    <div class="bar">
      <label for="search">Search</label>
      <input id="search" type="search" @input=${(e: Event) => filterChanged(() => (ui.search = (e.target as HTMLInputElement).value))} />
      <label for="group">Group</label>
      <select id="group" @change=${(e: Event) => filterChanged(() => (ui.group = (e.target as HTMLSelectElement).value))}>
        <option>All</option>
        <option>Screws</option>
        <option>Nuts</option>
        <option>Hooks</option>
        <option>Hinges</option>
      </select>
      <label><input type="checkbox" @change=${(e: Event) => filterChanged(() => (ui.onlyChanged = (e.target as HTMLInputElement).checked))} /> Only changed</label>
    </div>
    <div class="bar">
      <label for="percent">Percent</label>
      <input id="percent" type="number" step="any" />
      <button @click=${changePrices}>Change prices</button>
      <button @click=${resetAll}>Reset all</button>
    </div>
    <p>Found: ${total}</p>
    <p>Changed: ${changed}</p>
    <ul id="parts" role="list" aria-label="Parts" tabindex="0"
      style=${`padding-top:${start * ROW}px;padding-bottom:${(total - end) * ROW}px`}
      @scroll=${onScroll}>
      ${rows.map(
        it => html`<li key=${it.id} role="listitem" class="row">
          <span class="name">${it.name}</span>
          <span class="group">${it.group}</span>
          <input aria-label="Price" .value=${fmt(it.price)}
            @change=${(e: Event) => commit(it, e.target as HTMLInputElement)}
            @keydown=${(e: Event) => {
              if ((e as KeyboardEvent).key === "Enter") commit(it, e.target as HTMLInputElement);
            }} />
          ${it.price !== it.original
            ? html`<span class="was">was $${fmt(it.original)}</span>
                <button @click=${() => resetPart(it)}>Reset</button>`
            : null}
        </li>`
      )}
    </ul>
  `;
}

/** Draw the page. Runs after each change of the store, and when the list is scrolled. */
function draw() {
  void ui.revision; // read, so that a change of the revision draws the page again
  void ui.search;
  void ui.group;
  void ui.onlyChanged;

  const list = document.getElementById("parts");
  const found = matching();
  const total = found.length;

  // Where the view is now, from the scroll position of the list.
  const top = list ? Math.floor(list.scrollTop / ROW) : 0;
  let start = Math.max(0, top - BUFFER);
  start = Math.min(start, Math.max(0, total - WINDOW));
  const end = Math.min(total, start + WINDOW);
  shown = { start, end, total };

  let changed = 0;
  for (const it of items) if (it.price !== it.original) changed++;

  render(app, view(found.slice(start, end), total, changed, start, end));
}

/** Scrolling: draw again only when the view leaves the rows that are in the page. */
function onScroll() {
  const list = document.getElementById("parts");
  if (!list) return;
  const top = Math.floor(list.scrollTop / ROW);
  const visible = Math.ceil(list.clientHeight / ROW) + 1;
  if (top < shown.start || (shown.end < shown.total && top + visible > shown.end)) draw();
}

/** A change of search, group or checkbox: the list starts at the top again. */
function filterChanged(apply: () => void) {
  const list = document.getElementById("parts");
  if (list) list.scrollTop = 0;
  apply();
}

/** The prices in the data changed: draw the page again. */
function pricesChanged() {
  ui.revision++;
}

/** Enter or leaving the field: a valid new price counts, anything else shows the old one again. */
function commit(it: Item, input: HTMLInputElement) {
  const cents = parsePrice(input.value);
  if (cents !== null && cents !== it.price) {
    it.price = cents;
    pricesChanged();
  }
  input.value = fmt(it.price);
}

function resetPart(it: Item) {
  it.price = it.original;
  pricesChanged();
}

function resetAll() {
  for (const it of items) it.price = it.original;
  pricesChanged();
}

function changePrices() {
  const text = (document.getElementById("percent") as HTMLInputElement).value.trim();
  if (text === "") return;
  const percent = Number(text);
  if (!Number.isFinite(percent)) return;
  // Found now, before any price changes.
  for (const it of matching()) {
    const cents = Math.round((it.price * (100 + percent)) / 100);
    if (Number.isFinite(cents)) it.price = Math.max(1, cents); // never below one cent
  }
  pricesChanged();
}

ui.subscribe(draw);
