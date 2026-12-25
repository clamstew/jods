import { store } from "jods";
import { parts, type Part } from "../data/parts";

// State. Only changed prices are kept, in cents, by part id.
// A part whose price is the data price is not in `prices`.
const state = store({
  search: "",
  group: "All",
  onlyChanged: false,
  prices: {} as Record<string, number>,
});

type Row = {
  part: Part;
  li: HTMLLIElement;
  input: HTMLInputElement;
  was: HTMLSpanElement;
  reset: HTMLButtonElement;
  cents: number; // price shown now, in cents
  lower: string; // name in lower case, for search
};

type Filters = { words: string[]; group: string; onlyChanged: boolean };

function byId<T extends HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

const searchInput = byId<HTMLInputElement>("search");
const groupSelect = byId<HTMLSelectElement>("group");
const onlyCheck = byId<HTMLInputElement>("only");
const percentInput = byId<HTMLInputElement>("percent");
const applyBtn = byId<HTMLButtonElement>("apply");
const resetAllBtn = byId<HTMLButtonElement>("resetAll");
const foundEl = byId<HTMLParagraphElement>("found");
const changedEl = byId<HTMLParagraphElement>("changed");
const list = byId<HTMLUListElement>("list");

function fmt(cents: number): string {
  return (cents / 100).toFixed(2);
}

/** "3.20" -> 320. Null if it is not a number above 0. */
function parseCents(raw: string): number | null {
  const text = raw.trim().replace(/^\$/, "");
  if (!/^(\d+\.?\d*|\.\d+)$/.test(text)) return null;
  const cents = Math.round(Number(text) * 100);
  return cents > 0 ? cents : null;
}

function filters(): Filters {
  return {
    words: state.search.toLowerCase().split(/\s+/).filter(Boolean),
    group: state.group,
    onlyChanged: state.onlyChanged,
  };
}

function matches(row: Row, f: Filters, changed: boolean): boolean {
  if (f.group !== "All" && row.part.group !== f.group) return false;
  if (f.onlyChanged && !changed) return false;
  return f.words.every((word) => row.lower.includes(word));
}

/** Writes one price. At the data price, the part is no longer changed. */
function setPrice(row: Row, cents: number) {
  const prices = { ...state.prices };
  if (cents === row.part.price) delete prices[row.part.id];
  else prices[row.part.id] = cents;
  state.prices = prices;
}

/** Called on Enter or when the field is left. Invalid input shows the old price again. */
function commit(row: Row) {
  const cents = parseCents(row.input.value);
  if (cents !== null) setPrice(row, cents);
  row.input.value = fmt(state.prices[row.part.id] ?? row.part.price);
}

// The rows are made once, in the order of the data. Filters only show or hide them.
const rows: Row[] = [];
const fragment = document.createDocumentFragment();

for (const part of parts) {
  const li = document.createElement("li");

  const name = document.createElement("span");
  name.textContent = part.name;

  const group = document.createElement("span");
  group.textContent = part.group;

  const input = document.createElement("input");
  input.type = "text";
  input.inputMode = "decimal";
  input.size = 6;
  input.value = fmt(part.price);
  input.setAttribute("aria-label", "Price");

  const was = document.createElement("span");
  was.className = "was";
  was.textContent = `was $${fmt(part.price)}`;
  was.hidden = true;

  const reset = document.createElement("button");
  reset.type = "button";
  reset.textContent = "Reset";
  reset.hidden = true;

  li.append(name, " ", group, " ", input, " ", was, " ", reset);
  fragment.append(li);

  const row: Row = {
    part,
    li,
    input,
    was,
    reset,
    cents: part.price,
    lower: part.name.toLowerCase(),
  };
  rows.push(row);

  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") commit(row);
  });
  input.addEventListener("change", () => commit(row));
  reset.addEventListener("click", () => setPrice(row, part.price));
}

list.append(fragment);

/** Runs now, and after each change of the state. Shows, hides and updates the rows. */
function update() {
  const f = filters();
  const prices = state.prices;
  let found = 0;
  let changed = 0;

  for (const row of rows) {
    const override: number | undefined = prices[row.part.id];
    const isChanged = override !== undefined;
    const cents = isChanged ? override : row.part.price;
    if (isChanged) changed++;

    const show = matches(row, f, isChanged);
    if (show) found++;
    row.li.hidden = !show;

    if (cents !== row.cents) {
      row.cents = cents;
      row.input.value = fmt(cents);
    }
    row.was.hidden = !isChanged;
    row.reset.hidden = !isChanged;
  }

  foundEl.textContent = `Found: ${found}`;
  changedEl.textContent = `Changed: ${changed}`;
}

state.subscribe(update);

// Filters: the list starts at the top again.
searchInput.addEventListener("input", () => {
  state.search = searchInput.value;
  list.scrollTop = 0;
});
groupSelect.addEventListener("change", () => {
  state.group = groupSelect.value;
  list.scrollTop = 0;
});
onlyCheck.addEventListener("change", () => {
  state.onlyChanged = onlyCheck.checked;
  list.scrollTop = 0;
});

// Percent: changes all found parts, from their current price, rounded to the cent.
applyBtn.addEventListener("click", () => {
  const text = percentInput.value.trim();
  if (text === "") return;
  const percent = Number(text);
  if (!Number.isFinite(percent) || percent <= -100) return;

  const f = filters();
  const prices = { ...state.prices };
  for (const row of rows) {
    const override: number | undefined = prices[row.part.id];
    if (!matches(row, f, override !== undefined)) continue;
    const current = override ?? row.part.price;
    const next = Math.max(1, Math.round((current * (100 + percent)) / 100));
    if (next === row.part.price) delete prices[row.part.id];
    else prices[row.part.id] = next;
  }
  state.prices = prices;
});

resetAllBtn.addEventListener("click", () => {
  state.prices = {};
});
