import { onUpdate, store } from "jods";
import { parts } from "../data/parts";

// Layout: every row is exactly ROW pixels high (see style.css), so the list can be virtualized.
const ROW = 56;
const BUF = 10; // extra rows drawn above and below the visible area

// Current prices in cents, same order as `parts`. Changes are kept only while the page is open.
const prices: number[] = parts.map(p => p.price);
const lowerNames: string[] = parts.map(p => p.name.toLowerCase());

// State that the screen depends on. A write to one of these redraws the list.
const ui = store({ search: "", group: "All", onlyChanged: false, revision: 0 });

const app = document.querySelector<HTMLDivElement>("#app")!;
app.innerHTML = `
  <h1>Prices of a hardware store</h1>
  <div class="bar">
    <label for="search">Search</label>
    <input id="search" type="search" autocomplete="off">
    <label for="group">Group</label>
    <select id="group">
      <option>All</option><option>Screws</option><option>Nuts</option><option>Hooks</option><option>Hinges</option>
    </select>
    <input id="onlyChanged" type="checkbox">
    <label for="onlyChanged">Only changed</label>
  </div>
  <div class="bar">
    <label for="percent">Percent</label>
    <input id="percent" type="number" step="any">
    <button id="changePrices" type="button">Change prices</button>
    <button id="resetAll" type="button">Reset all</button>
  </div>
  <p id="found"></p>
  <p id="changed"></p>
  <ul id="list" role="list" aria-label="Parts"></ul>
`;

const searchInput = document.querySelector<HTMLInputElement>("#search")!;
const groupSelect = document.querySelector<HTMLSelectElement>("#group")!;
const onlyChangedBox = document.querySelector<HTMLInputElement>("#onlyChanged")!;
const percentInput = document.querySelector<HTMLInputElement>("#percent")!;
const changePricesButton = document.querySelector<HTMLButtonElement>("#changePrices")!;
const resetAllButton = document.querySelector<HTMLButtonElement>("#resetAll")!;
const foundEl = document.querySelector<HTMLParagraphElement>("#found")!;
const changedEl = document.querySelector<HTMLParagraphElement>("#changed")!;
const list = document.querySelector<HTMLUListElement>("#list")!;

/** Rows that are in the DOM, by part index. */
const rows = new Map<number, HTMLLIElement>();
/** Part indexes that are found now, in data order. */
let filtered: number[] = [];
let filterKey = "";
let lastView = "";
/** True while draw() runs, so that a blur caused by removing a row does not change prices. */
let drawing = false;

function fmt(cents: number): string {
  return (cents / 100).toFixed(2);
}

/** Returns the price in cents, or null when the text is not a number above 0. */
function parsePrice(text: string): number | null {
  const t = text.trim();
  if (!/^(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const cents = Math.round(Number(t) * 100);
  return cents > 0 ? cents : null;
}

function filterParts(search: string, group: string, onlyChanged: boolean): number[] {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const out: number[] = [];
  for (let i = 0; i < parts.length; i++) {
    if (group !== "All" && parts[i].group !== group) continue;
    if (onlyChanged && prices[i] === parts[i].price) continue;
    const name = lowerNames[i];
    if (words.every(w => name.includes(w))) out.push(i);
  }
  return out;
}

function createRow(idx: number): HTMLLIElement {
  const li = document.createElement("li");
  li.setAttribute("role", "listitem");
  li.innerHTML = `<span class="name"></span><span class="group"></span>` +
    `<input class="price" aria-label="Price" inputmode="decimal" autocomplete="off">` +
    `<span class="was" hidden></span><button type="button" hidden>Reset</button>`;
  li.querySelector<HTMLElement>(".name")!.textContent = parts[idx].name;
  li.querySelector<HTMLElement>(".group")!.textContent = parts[idx].group;

  const input = li.querySelector<HTMLInputElement>("input")!;
  input.addEventListener("keydown", e => {
    if (e.key === "Enter") {
      e.preventDefault();
      commitPrice(idx, input);
    }
  });
  input.addEventListener("blur", () => {
    if (!drawing) commitPrice(idx, input);
  });
  li.querySelector<HTMLButtonElement>("button")!.addEventListener("click", () => resetOne(idx));
  return li;
}

function updateRow(li: HTMLLIElement, idx: number): void {
  const input = li.querySelector<HTMLInputElement>("input")!;
  const was = li.querySelector<HTMLElement>(".was")!;
  const reset = li.querySelector<HTMLButtonElement>("button")!;
  const price = prices[idx];
  const original = parts[idx].price;
  const isChanged = price !== original;

  // A field the owner is typing in keeps its text.
  if (document.activeElement !== input && input.value !== fmt(price)) {
    input.value = fmt(price);
  }
  was.hidden = !isChanged;
  was.textContent = isChanged ? `was $${fmt(original)}` : "";
  reset.hidden = !isChanged;
}

/** Reads the field of one part. Valid numbers count; others show the old price again. */
function commitPrice(idx: number, input: HTMLInputElement): void {
  const cents = parsePrice(input.value);
  if (cents !== null) prices[idx] = cents;
  input.value = fmt(prices[idx]);
  ui.revision++; // redraws
}

function resetOne(idx: number): void {
  prices[idx] = parts[idx].price;
  ui.revision++;
  rows.get(idx)?.querySelector<HTMLInputElement>("input")?.focus();
}

function draw(): void {
  const { search, group, onlyChanged, revision } = ui;
  const view = `${search}\n${group}\n${onlyChanged}`;
  const key = `${view}\n${onlyChanged ? revision : 0}`;
  const viewChanged = view !== lastView;
  lastView = view;
  if (key !== filterKey) {
    filterKey = key;
    filtered = filterParts(search, group, onlyChanged);
  }

  const n = filtered.length;
  const viewport = list.clientHeight || 600;
  const maxTop = Math.max(0, n * ROW - viewport);
  // A new search, group or filter starts at the top; otherwise keep the scroll position.
  const top = viewChanged ? 0 : Math.min(list.scrollTop, maxTop);
  const first = Math.max(0, Math.floor(top / ROW) - BUF);
  const last = Math.min(n, Math.ceil((top + viewport) / ROW) + BUF);

  drawing = true;
  try {
    const wanted = filtered.slice(first, last);
    const keep = new Set(wanted);
    for (const [idx, li] of rows) {
      if (!keep.has(idx)) {
        li.remove();
        rows.delete(idx);
      }
    }
    // Put the rows in order. Rows already in place are not moved, so the focus stays.
    let cursor: Element | null = list.firstElementChild;
    for (const idx of wanted) {
      let li = rows.get(idx);
      if (!li) {
        li = createRow(idx);
        rows.set(idx, li);
      }
      updateRow(li, idx);
      if (cursor && li === cursor) cursor = cursor.nextElementSibling;
      else list.insertBefore(li, cursor);
    }
    // Spacers keep the total height at n rows, so the scroll bar is right.
    list.style.paddingTop = `${first * ROW}px`;
    list.style.paddingBottom = `${(n - last) * ROW}px`;
    if (list.scrollTop !== top) list.scrollTop = top;
  } finally {
    drawing = false;
  }

  let changed = 0;
  for (let i = 0; i < prices.length; i++) if (prices[i] !== parts[i].price) changed++;
  foundEl.textContent = `Found: ${n}`;
  changedEl.textContent = `Changed: ${changed}`;
}

// Controls
searchInput.addEventListener("input", () => {
  ui.search = searchInput.value;
});
groupSelect.addEventListener("change", () => {
  ui.group = groupSelect.value;
});
onlyChangedBox.addEventListener("change", () => {
  ui.onlyChanged = onlyChangedBox.checked;
});

changePricesButton.addEventListener("click", () => {
  const text = percentInput.value.trim();
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(text)) return; // empty or not a number: nothing changes
  const percent = Number(text);
  if (!Number.isFinite(percent)) return;
  // `filtered` is current: every change above has redrawn it.
  for (const idx of filtered) {
    const next = Math.round((prices[idx] * (100 + percent)) / 100 + 1e-7);
    prices[idx] = Math.max(1, next); // never below one cent
  }
  ui.revision++;
});

resetAllButton.addEventListener("click", () => {
  for (let i = 0; i < parts.length; i++) prices[i] = parts[i].price;
  ui.revision++;
});

// The list: draw the visible part of it again when it is scrolled or the window changes size.
list.addEventListener("scroll", () => draw());
window.addEventListener("resize", () => draw());

// Draw now, and again whenever a value that draw() reads in `ui` changes.
onUpdate(ui, () => draw());
