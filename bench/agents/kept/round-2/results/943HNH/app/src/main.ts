import { onUpdate, store } from "jods";
import { batch } from "jods/batch";
import { html, render } from "jods/html";
import { parts, type Part } from "../data/parts";

const ROW = 44; // px: every row has this height, so the list can be virtual
const VIEW = 480; // px: height of the box that scrolls
const EXTRA = 10; // rows drawn above and below the visible part
const MAX_CENTS = 1_000_000_000; // highest price the app allows: $10,000,000

type State = {
  query: string;
  group: string;
  onlyChanged: boolean;
  top: number; // scroll position of the list
  prices: Record<string, number>; // current price in cents, by part id
};

const db = store<State>({
  query: "",
  group: "All",
  onlyChanged: false,
  top: 0,
  prices: Object.fromEntries(parts.map(p => [p.id, p.price])),
});

const app = document.querySelector<HTMLElement>("#app")!;
const lowerNames = parts.map(p => p.name.toLowerCase());
// Text typed in a price field that is not committed yet. Not in the store: typing does not draw.
const drafts = new Map<string, string>();
// The percent field. Not in the store either: typing does not change any part.
let percentText = "";

const isChanged = (p: Part) => db.prices[p.id] !== p.price;
const fmt = (cents: number) => (cents / 100).toFixed(2);

function found(): Part[] {
  const words = db.query.toLowerCase().split(/\s+/).filter(w => w !== "");
  const out: Part[] = [];
  parts.forEach((p, i) => {
    if (db.group !== "All" && p.group !== db.group) return;
    if (db.onlyChanged && !isChanged(p)) return;
    if (words.every(w => lowerNames[i].includes(w))) out.push(p);
  });
  return out;
}

function changedCount(): number {
  let n = 0;
  for (const p of parts) if (isChanged(p)) n++;
  return n;
}

/** Dollars such as "3.20" to cents. Null if it is not a number above 0. */
function parseDollars(text: string): number | null {
  const t = text.trim();
  if (!/^(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const cents = Math.round(Number(t) * 100);
  return cents >= 1 && cents <= MAX_CENTS ? cents : null;
}

/** Changes a price that was typed. Invalid text brings back the price from before. */
function commit(p: Part, input: HTMLInputElement) {
  drafts.delete(p.id);
  const cents = parseDollars(input.value);
  if (cents !== null && cents !== db.prices[p.id]) db.prices[p.id] = cents;
  input.value = fmt(db.prices[p.id]);
}

function reset(p: Part) {
  drafts.delete(p.id);
  db.prices[p.id] = p.price;
}

function resetAll() {
  drafts.clear();
  batch(db, () => {
    for (const p of parts) if (isChanged(p)) db.prices[p.id] = p.price;
  });
}

function changePrices() {
  const text = percentText.trim();
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(text)) return;
  const factor = 100 + Number(text);
  const list = found(); // the parts found now, not the ones on the screen
  batch(db, () => {
    for (const p of list) {
      const now = db.prices[p.id];
      db.prices[p.id] = Math.min(MAX_CENTS, Math.max(1, Math.round((now * factor) / 100)));
    }
  });
}

/** Changes the search or a filter, and starts the list at the top again. */
function changeFilter(change: () => void) {
  batch(db, () => {
    change();
    db.top = 0;
  });
  const viewport = document.getElementById("viewport");
  if (viewport) viewport.scrollTop = 0;
}

function paint() {
  const list = found();
  const changed = changedCount();
  const first = Math.max(0, Math.floor(db.top / ROW) - EXTRA);
  const last = Math.min(list.length, Math.ceil((db.top + VIEW) / ROW) + EXTRA);

  const shown = new Set<string>();
  for (let i = first; i < last; i++) shown.add(list[i].id);
  for (const id of [...drafts.keys()]) if (!shown.has(id)) drafts.delete(id);

  const rows = [];
  for (let i = first; i < last; i++) {
    const p = list[i];
    const changedNow = isChanged(p);
    rows.push(html`<li key=${p.id} style="top: ${i * ROW}px">
      <span class="name">${p.name}</span>
      <span class="group">${p.group}</span>
      <input
        class="price"
        aria-label="Price"
        inputmode="decimal"
        .value=${drafts.get(p.id) ?? fmt(db.prices[p.id])}
        @input=${(e: any) => drafts.set(p.id, e.currentTarget.value)}
        @blur=${(e: any) => commit(p, e.currentTarget)}
        @keydown=${(e: any) => { if (e.key === "Enter") commit(p, e.currentTarget); }}
      />
      ${changedNow ? html`<span class="was">was $${fmt(p.price)}</span>
        <button @click=${() => reset(p)}>Reset</button>` : null}
    </li>`);
  }

  render(app, html`
    <header>
      <label>Search <input aria-label="Search" type="search"
        @input=${(e: any) => changeFilter(() => { db.query = e.target.value; })} /></label>
      <label>Group <select aria-label="Group" .value=${db.group}
        @change=${(e: any) => changeFilter(() => { db.group = e.target.value; })}>
        <option>All</option><option>Screws</option><option>Nuts</option>
        <option>Hooks</option><option>Hinges</option>
      </select></label>
      <label><input type="checkbox" aria-label="Only changed" .checked=${db.onlyChanged}
        @change=${(e: any) => changeFilter(() => { db.onlyChanged = e.target.checked; })} /> Only changed</label>
    </header>
    <div class="bar">
      <label>Percent <input aria-label="Percent" type="number" step="any"
        @input=${(e: any) => { percentText = e.target.value; }} /></label>
      <button @click=${changePrices}>Change prices</button>
      <button @click=${resetAll}>Reset all</button>
    </div>
    <p>Found: ${list.length}</p>
    <p>Changed: ${changed}</p>
    <div id="viewport" class="viewport" @scroll=${(e: any) => { db.top = e.currentTarget.scrollTop; }}>
      <ul role="list" aria-label="Parts" style="height: ${list.length * ROW}px">
        ${rows}
      </ul>
    </div>
  `);
}

// paint() reads the store, so it runs now and again after every change to what it read.
// A change made while painting (for example a blur) is painted once more afterwards.
let painting = false;
let again = false;
function draw() {
  if (painting) {
    again = true;
    return;
  }
  painting = true;
  try {
    paint();
  } finally {
    painting = false;
  }
  if (again) {
    again = false;
    draw();
  }
}

onUpdate(db, draw);
