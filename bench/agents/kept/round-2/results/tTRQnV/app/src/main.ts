import { store } from "jods";
import { parts } from "../data/parts";

/** Height of one part in the list, in pixels. Rows are placed at fixed heights. */
const ROW_H = 44;
/** Extra rows drawn above and below the visible area. */
const OVERSCAN = 10;

const state = store({
  query: "",
  group: "All",
  onlyChanged: false,
  /** Current price of each part in cents, same order as `parts`. */
  prices: parts.map((p) => p.price) as number[],
});

const lowerNames = parts.map((p) => p.name.toLowerCase());

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const searchInput = $<HTMLInputElement>("search");
const groupSelect = $<HTMLSelectElement>("group");
const onlyChangedBox = $<HTMLInputElement>("only-changed");
const percentInput = $<HTMLInputElement>("percent");
const changePricesButton = $<HTMLButtonElement>("change-prices");
const resetAllButton = $<HTMLButtonElement>("reset-all");
const foundEl = $<HTMLSpanElement>("found");
const changedEl = $<HTMLSpanElement>("changed");
const scroller = $<HTMLDivElement>("scroller");
const list = $<HTMLUListElement>("parts");

/** Indexes into `parts` that are found now, in data order. */
let filtered: number[] = [];
/** Position in `filtered` for each part index, -1 when not found. */
const posOf = new Int32Array(parts.length).fill(-1);

interface Row {
  li: HTMLLIElement;
  input: HTMLInputElement;
  was: HTMLSpanElement;
  reset: HTMLButtonElement;
}
/** Rows that exist in the DOM, by part index. */
const rows = new Map<number, Row>();

function fmt(cents: number): string {
  return (cents / 100).toFixed(2);
}

/** "3.20" -> 320. Returns null when the text is not a number above 0. */
function parseDollars(text: string): number | null {
  const t = text.trim().replace(/^\$/, "");
  if (!/^(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const cents = Math.round(Number(t) * 100);
  return cents > 0 && cents <= 1e9 ? cents : null;
}

function computeFiltered(): void {
  const words = state.query.toLowerCase().split(/\s+/).filter(Boolean);
  const group = state.group;
  const onlyChanged = state.onlyChanged;
  const prices = state.prices;
  const out: number[] = [];
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (group !== "All" && part.group !== group) continue;
    if (onlyChanged && prices[i] === part.price) continue;
    if (words.length > 0) {
      const name = lowerNames[i];
      if (!words.every((w) => name.includes(w))) continue;
    }
    out.push(i);
  }
  filtered = out;
  posOf.fill(-1);
  for (let pos = 0; pos < out.length; pos++) posOf[out[pos]] = pos;
}

function setPrice(idx: number, cents: number): void {
  if (state.prices[idx] === cents) return;
  const prices = state.prices.slice();
  prices[idx] = cents;
  state.prices = prices;
}

/** Called on Enter and when the field is left. Invalid text shows the old price again. */
function commitPrice(idx: number, input: HTMLInputElement): void {
  const cents = parseDollars(input.value);
  if (cents !== null) setPrice(idx, cents);
  input.value = fmt(state.prices[idx]);
}

function createRow(idx: number): Row {
  const part = parts[idx];
  const li = document.createElement("li");
  li.className = "part";

  const name = document.createElement("span");
  name.className = "name";
  name.textContent = part.name;

  const group = document.createElement("span");
  group.className = "group";
  group.textContent = part.group;

  const input = document.createElement("input");
  input.type = "text";
  input.inputMode = "decimal";
  input.className = "price";
  input.setAttribute("aria-label", "Price");
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") commitPrice(idx, input);
  });
  input.addEventListener("change", () => commitPrice(idx, input));

  const was = document.createElement("span");
  was.className = "was";

  const reset = document.createElement("button");
  reset.type = "button";
  reset.textContent = "Reset";
  reset.addEventListener("click", () => setPrice(idx, parts[idx].price));

  li.append(name, group, input, was, reset);
  return { li, input, was, reset };
}

function syncRow(row: Row, idx: number, pos: number): void {
  const part = parts[idx];
  const cur = state.prices[idx];
  const changed = cur !== part.price;
  // Do not overwrite text the owner is typing right now.
  if (row.input !== document.activeElement) row.input.value = fmt(cur);
  row.was.textContent = changed ? `was $${fmt(part.price)}` : "";
  row.reset.hidden = !changed;
  row.li.style.top = `${pos * ROW_H}px`;
  row.li.setAttribute("aria-posinset", String(pos + 1));
  row.li.setAttribute("aria-setsize", String(filtered.length));
}

/** Draws only the rows that are in view, plus a few above and below. */
function renderWindow(): void {
  const top = scroller.scrollTop;
  const viewH = scroller.clientHeight;
  const first = Math.max(0, Math.floor(top / ROW_H) - OVERSCAN);
  const last = Math.min(filtered.length - 1, Math.floor((top + viewH) / ROW_H) + OVERSCAN);

  for (const [idx, row] of rows) {
    const pos = posOf[idx];
    const outside = pos < first || pos > last;
    // A row with the focus stays until the owner leaves it, so typing is not lost.
    if (outside && !row.li.contains(document.activeElement)) {
      row.li.remove();
      rows.delete(idx);
    }
  }

  // Put the rows in data order in the DOM, so screen readers read them in order.
  let prev: HTMLLIElement | null = null;
  for (let pos = first; pos <= last; pos++) {
    const idx = filtered[pos];
    let row = rows.get(idx);
    if (!row) {
      row = createRow(idx);
      rows.set(idx, row);
    }
    syncRow(row, idx, pos);
    const expected: ChildNode | null = prev ? prev.nextSibling : list.firstChild;
    if (row.li !== expected) list.insertBefore(row.li, expected);
    prev = row.li;
  }
}

/** Runs after every change of the store. */
function update(): void {
  computeFiltered();
  list.style.height = `${filtered.length * ROW_H}px`;
  foundEl.textContent = `Found: ${filtered.length}`;

  const prices = state.prices;
  let changed = 0;
  for (let i = 0; i < parts.length; i++) {
    if (prices[i] !== parts[i].price) changed++;
  }
  changedEl.textContent = `Changed: ${changed}`;

  renderWindow();
}

/** A change of search, group or checkbox starts the list at the top again. */
function startAtTop(change: () => void): void {
  scroller.scrollTop = 0;
  change();
}

searchInput.addEventListener("input", () => {
  startAtTop(() => (state.query = searchInput.value));
});
groupSelect.addEventListener("change", () => {
  startAtTop(() => (state.group = groupSelect.value));
});
onlyChangedBox.addEventListener("change", () => {
  startAtTop(() => (state.onlyChanged = onlyChangedBox.checked));
});

changePricesButton.addEventListener("click", () => {
  if (percentInput.value.trim() === "") return;
  const pct = Number(percentInput.value);
  if (!Number.isFinite(pct)) return;
  computeFiltered();
  const prices = state.prices.slice();
  for (const idx of filtered) {
    const next = Math.round((prices[idx] * (100 + pct)) / 100 + 1e-9);
    prices[idx] = Math.max(1, next);
  }
  state.prices = prices;
});

resetAllButton.addEventListener("click", () => {
  state.prices = parts.map((p) => p.price);
});

scroller.addEventListener("scroll", renderWindow);
window.addEventListener("resize", renderWindow);

state.subscribe(update);
