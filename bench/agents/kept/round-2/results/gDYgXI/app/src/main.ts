import { onUpdate, store } from "jods";
import { parts } from "../data/parts";

/** One part on the page, with its current price in cents. */
type Row = {
  lower: string; // lower-case name, for the search
  group: string;
  original: number; // price from the data, in cents
  price: number; // price now, in cents
  found: boolean; // matches the search, group and "Only changed" now
  li: HTMLLIElement;
  input: HTMLInputElement;
  was: HTMLSpanElement;
  reset: HTMLButtonElement;
};

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

const search = $<HTMLInputElement>("search");
const groupSelect = $<HTMLSelectElement>("group");
const onlyChanged = $<HTMLInputElement>("only-changed");
const percent = $<HTMLInputElement>("percent");
const changePricesBtn = $<HTMLButtonElement>("change-prices");
const resetAllBtn = $<HTMLButtonElement>("reset-all");
const foundEl = $<HTMLElement>("found");
const changedEl = $<HTMLElement>("changed");
const list = $<HTMLUListElement>("parts");

/** The filter the owner chooses. Changing it runs onUpdate below. */
const filters = store({ search: "", group: "All", onlyChanged: false });

/** 1234 -> "12.34" */
function dollars(cents: number): string {
  return `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
}

/** "3.20", "3", "$3.2" -> 320. Anything else, or not above 0, gives null. */
function parseDollars(text: string): number | null {
  const t = text.trim().replace(/^\$\s*/, "");
  if (!/^(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const cents = Math.round(Number(t) * 100);
  return Number.isSafeInteger(cents) && cents > 0 ? cents : null;
}

/** Show a price in the row: the field, the "was" text and the Reset button. */
function setPrice(row: Row, cents: number): void {
  row.price = cents;
  row.input.value = dollars(cents);
  const changed = cents !== row.original;
  row.was.textContent = `was $${dollars(row.original)}`;
  row.was.hidden = !changed;
  row.reset.hidden = !changed;
}

/** Take the typed text as the new price, or go back to the price before. */
function commit(row: Row): void {
  setPrice(row, parseDollars(row.input.value) ?? row.price);
  applyFilter();
}

/**
 * Show the rows that match the filter, and update the counts.
 * It does not touch the scroll position.
 */
function applyFilter(): void {
  const words = filters.search.toLowerCase().split(/\s+/).filter((w) => w !== "");
  const group = filters.group;
  const changedOnly = filters.onlyChanged;
  let found = 0;
  let changed = 0;
  for (const row of rows) {
    const isChanged = row.price !== row.original;
    if (isChanged) changed++;
    const ok =
      (group === "All" || row.group === group) &&
      (!changedOnly || isChanged) &&
      words.every((w) => row.lower.includes(w));
    row.found = ok;
    if (ok) found++;
    const hide = !ok;
    if (row.li.hidden !== hide) row.li.hidden = hide;
  }
  foundEl.textContent = `Found: ${found}`;
  changedEl.textContent = `Changed: ${changed}`;
}

// Build all rows once, in the order of the data.
const fragment = document.createDocumentFragment();
const rows: Row[] = parts.map((part) => {
  const li = document.createElement("li");
  li.setAttribute("role", "listitem");

  const name = document.createElement("span");
  name.className = "name";
  name.textContent = part.name;

  const group = document.createElement("span");
  group.className = "group";
  group.textContent = part.group;

  const input = document.createElement("input");
  input.type = "text";
  input.inputMode = "decimal";
  input.setAttribute("aria-label", "Price");

  const was = document.createElement("span");
  was.className = "was";

  const reset = document.createElement("button");
  reset.type = "button";
  reset.textContent = "Reset";

  li.append(name, group, input, was, reset);
  fragment.append(li);

  const row: Row = {
    lower: part.name.toLowerCase(),
    group: part.group,
    original: part.price,
    price: part.price,
    found: true,
    li,
    input,
    was,
    reset,
  };

  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      commit(row);
    }
  });
  input.addEventListener("change", () => commit(row));
  reset.addEventListener("click", () => {
    setPrice(row, row.original);
    applyFilter();
  });

  setPrice(row, part.price);
  return row;
});
list.append(fragment);

// Filter changes: show the matching rows and start at the top again.
onUpdate(filters, () => {
  applyFilter();
  list.scrollTop = 0;
});

search.addEventListener("input", () => {
  filters.search = search.value;
});
groupSelect.addEventListener("change", () => {
  filters.group = groupSelect.value;
});
onlyChanged.addEventListener("change", () => {
  filters.onlyChanged = onlyChanged.checked;
});

changePricesBtn.addEventListener("click", () => {
  const text = percent.value.trim();
  if (text === "") return;
  const p = Number(text);
  if (!Number.isFinite(p) || p <= -100) return;

  // Work out all new prices first, so nothing changes if one is not valid.
  const next = rows
    .filter((row) => row.found)
    .map((row) => ({ row, cents: Math.max(1, Math.round((row.price * (100 + p)) / 100 + 1e-7)) }));
  if (!next.every(({ cents }) => Number.isSafeInteger(cents))) return;

  for (const { row, cents } of next) setPrice(row, cents);
  applyFilter();
});

resetAllBtn.addEventListener("click", () => {
  for (const row of rows) {
    if (row.price !== row.original) setPrice(row, row.original);
  }
  applyFilter();
});
