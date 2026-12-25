import { store } from "jods";
import { batch } from "jods/batch";
import { parts } from "../data/parts";

// Height of one row in pixels. Must match `#parts li` in style.css.
const ROW_HEIGHT = 44;
// Extra rows drawn above and below the visible part of the list.
const OVERSCAN = 10;

type Row = {
  index: number; // index into `parts`
  li: HTMLLIElement;
  input: HTMLInputElement;
  was: HTMLElement;
  reset: HTMLButtonElement;
  dirty: boolean; // typed in the price field, not yet entered
};

// Current price of each part in cents, by part id. A part is changed when it differs from its data price.
const initialPrices: Record<string, number> = {};
for (const part of parts) initialPrices[part.id] = part.price;

const state = store({
  search: "",
  group: "All",
  onlyChanged: false,
  prices: initialPrices,
});

const lowerNames = parts.map((part) => part.name.toLowerCase());
const rows = new Map<number, Row>(); // the rows drawn now, by part index
let matched: number[] = []; // indices of the parts that are found now, in list order

function $<T extends HTMLElement>(selector: string): T {
  return document.querySelector<T>(selector)!;
}

const searchInput = $<HTMLInputElement>("#search");
const groupSelect = $<HTMLSelectElement>("#group");
const onlyChangedBox = $<HTMLInputElement>("#only-changed");
const percentInput = $<HTMLInputElement>("#percent");
const changePricesButton = $<HTMLButtonElement>("#change-prices");
const resetAllButton = $<HTMLButtonElement>("#reset-all");
const foundEl = $<HTMLElement>("#found");
const changedEl = $<HTMLElement>("#changed");
const list = $<HTMLUListElement>("#parts");

function formatPrice(cents: number): string {
  return (cents / 100).toFixed(2);
}

/** "3.20" -> 320. Returns null when the text is not a price above 0. */
function parsePrice(text: string): number | null {
  const s = text.trim();
  if (!/^(\d+\.?\d*|\.\d+)$/.test(s)) return null;
  const cents = Math.round(Number((Number(s) * 100).toFixed(6)));
  return Number.isSafeInteger(cents) && cents >= 1 ? cents : null;
}

/** Works out which parts are found now and how many are changed. Runs after every change of the state. */
function refresh(): void {
  const words = state.search
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter((word) => word !== "");
  const group = state.group;
  const onlyChanged = state.onlyChanged;

  const next: number[] = [];
  let changed = 0;
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    const isChanged = state.prices[part.id] !== part.price;
    if (isChanged) changed++;
    if (onlyChanged && !isChanged) continue;
    if (group !== "All" && part.group !== group) continue;
    const name = lowerNames[i];
    if (words.every((word) => name.includes(word))) next.push(i);
  }

  matched = next;
  foundEl.textContent = `Found: ${matched.length}`;
  changedEl.textContent = `Changed: ${changed}`;
  renderRows();
}

function createRow(index: number): Row {
  const part = parts[index];

  const li = document.createElement("li");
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
  const was = document.createElement("span");
  was.className = "was";
  was.textContent = `was $${formatPrice(part.price)}`;
  const reset = document.createElement("button");
  reset.type = "button";
  reset.textContent = "Reset";
  li.append(name, group, input, was, reset);

  const row: Row = { index, li, input, was, reset, dirty: false };
  input.addEventListener("input", () => {
    row.dirty = true;
  });
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") commitRow(row);
  });
  input.addEventListener("blur", () => commitRow(row));
  reset.addEventListener("click", () => resetRow(row));
  return row;
}

/** Takes the typed price if it is valid. Otherwise the field shows the price from before again. */
function commitRow(row: Row): void {
  if (!row.dirty) return;
  row.dirty = false;
  const id = parts[row.index].id;
  const cents = parsePrice(row.input.value);
  if (cents !== null) state.prices[id] = cents;
  row.input.value = formatPrice(state.prices[id]);
}

function resetRow(row: Row): void {
  row.dirty = false;
  const part = parts[row.index];
  state.prices[part.id] = part.price;
  row.input.value = formatPrice(part.price);
}

/** Shows the current state in a row. Keeps what the owner is typing. */
function updateRow(row: Row): void {
  const part = parts[row.index];
  const price = state.prices[part.id];
  const changed = price !== part.price;
  row.was.hidden = !changed;
  row.reset.hidden = !changed;
  if (!row.dirty) {
    const text = formatPrice(price);
    if (row.input.value !== text) row.input.value = text;
  }
}

/** Draws only the rows in view. The padding stands in for the rows above and below. */
function renderRows(): void {
  const count = matched.length;
  const top = list.scrollTop;
  const viewHeight = Math.max(list.clientHeight, 600);
  const first = Math.min(count, Math.max(0, Math.floor(top / ROW_HEIGHT) - OVERSCAN));
  const last = Math.min(count, Math.ceil((top + viewHeight) / ROW_HEIGHT) + OVERSCAN);
  const shown = new Set(matched.slice(first, last));

  // A row that leaves the view with a typed price that was not entered yet: enter it first.
  let saved = false;
  for (const row of rows.values()) {
    if (row.dirty && !shown.has(row.index)) {
      commitRow(row);
      saved = true;
    }
  }
  if (saved) {
    renderRows();
    return;
  }

  for (const [index, row] of rows) {
    if (!shown.has(index)) {
      row.li.remove();
      rows.delete(index);
    }
  }

  list.style.paddingTop = `${first * ROW_HEIGHT}px`;
  list.style.paddingBottom = `${(count - last) * ROW_HEIGHT}px`;

  let position = 0;
  for (let k = first; k < last; k++) {
    const index = matched[k];
    let row = rows.get(index);
    if (!row) {
      row = createRow(index);
      rows.set(index, row);
    }
    updateRow(row);
    if (list.children[position] !== row.li) {
      list.insertBefore(row.li, list.children[position] ?? null);
    }
    position++;
  }
}

function commitAllDirty(): void {
  for (const row of [...rows.values()]) commitRow(row);
}

searchInput.addEventListener("input", () => {
  state.search = searchInput.value;
  list.scrollTop = 0;
  renderRows();
});

groupSelect.addEventListener("change", () => {
  state.group = groupSelect.value;
  list.scrollTop = 0;
  renderRows();
});

onlyChangedBox.addEventListener("change", () => {
  state.onlyChanged = onlyChangedBox.checked;
  list.scrollTop = 0;
  renderRows();
});

list.addEventListener("scroll", () => renderRows());

changePricesButton.addEventListener("click", () => {
  commitAllDirty();
  const text = percentInput.value.trim();
  if (text === "") return;
  const percent = Number(text);
  // A change of -100 % or less would make prices 0 or below.
  if (!Number.isFinite(percent) || percent <= -100) return;

  const found = matched;
  batch(state, () => {
    for (const index of found) {
      const id = parts[index].id;
      const current = state.prices[id];
      state.prices[id] = Math.max(1, Math.round(Number(((current * (100 + percent)) / 100).toFixed(6))));
    }
  });
});

resetAllButton.addEventListener("click", () => {
  for (const row of rows.values()) row.dirty = false;
  batch(state, () => {
    for (const part of parts) {
      if (state.prices[part.id] !== part.price) state.prices[part.id] = part.price;
    }
  });
});

state.subscribe(() => refresh());
