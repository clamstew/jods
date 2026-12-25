import { onUpdate, store } from "jods";
import { parts, type Part } from "../data/parts";

type Row = {
  part: Part;
  /** The name in lower case, for the search. */
  lower: string;
  /** The current price in cents. */
  cents: number;
  el: HTMLLIElement;
  input: HTMLInputElement;
  was: HTMLElement;
  reset: HTMLButtonElement;
};

function $<T extends Element>(selector: string): T {
  return document.querySelector<T>(selector)!;
}

const search = $<HTMLInputElement>("#search");
const groupSelect = $<HTMLSelectElement>("#group");
const onlyChangedBox = $<HTMLInputElement>("#only-changed");
const percentInput = $<HTMLInputElement>("#percent");
const changePricesButton = $<HTMLButtonElement>("#change-prices");
const resetAllButton = $<HTMLButtonElement>("#reset-all");
const foundText = $<HTMLElement>("#found");
const changedText = $<HTMLElement>("#changed");
const list = $<HTMLUListElement>("#parts");

/** The filters. Changing one of them shows the list again from the top. */
const view = store({ query: "", group: "All", onlyChanged: false, percent: "" });
/** The counts above the list. */
const counts = store({ found: 0, changed: 0 });

/** Every part, in the order of the data. */
let rows: Row[] = [];
/** The rows that are shown now. Change prices works on these. */
let found: Row[] = [];

function formatPrice(cents: number): string {
  return (cents / 100).toFixed(2);
}

/** The price in cents, or null when the text is not a number above 0. */
function parsePrice(text: string): number | null {
  const match = /^\$?(\d+(\.\d*)?|\.\d+)$/.exec(text.trim());
  if (!match) return null;
  const cents = Math.round(Number(match[1]) * 100);
  return cents >= 1 && Number.isSafeInteger(cents) ? cents : null;
}

function makeRow(part: Part, index: number): Row {
  const el = document.createElement("li");
  el.setAttribute("role", "listitem");
  el.dataset.index = String(index);

  const name = document.createElement("span");
  name.className = "name";
  name.textContent = part.name;

  const group = document.createElement("span");
  group.className = "group";
  group.textContent = part.group;

  const input = document.createElement("input");
  input.type = "text";
  input.inputMode = "decimal";
  input.autocomplete = "off";
  input.setAttribute("aria-label", "Price");

  const was = document.createElement("span");
  was.className = "was";

  const reset = document.createElement("button");
  reset.type = "button";
  reset.textContent = "Reset";

  el.append(name, group, input, was, reset);
  return { part, lower: part.name.toLowerCase(), cents: part.price, el, input, was, reset };
}

/** Shows the row's current price, and the old price and Reset button if it is changed. */
function paint(row: Row) {
  const changed = row.cents !== row.part.price;
  row.input.value = formatPrice(row.cents);
  row.was.textContent = `was $${formatPrice(row.part.price)}`;
  row.was.hidden = !changed;
  row.reset.hidden = !changed;
}

function setCents(row: Row, cents: number) {
  row.cents = cents;
  paint(row);
}

function countChanged() {
  counts.changed = rows.reduce((n, row) => n + (row.cents !== row.part.price ? 1 : 0), 0);
}

function rowOf(element: HTMLElement): Row {
  return rows[Number(element.closest("li")!.dataset.index)];
}

function commitInput(row: Row) {
  // An invalid price brings back the old one, because paint() writes it into the field.
  setCents(row, parsePrice(row.input.value) ?? row.cents);
  countChanged();
}

function applyFilter() {
  const words = view.query.toLowerCase().split(/\s+/).filter(Boolean);
  const group = view.group;
  const onlyChangedOn = view.onlyChanged;

  found = [];
  for (const row of rows) {
    const show =
      (group === "All" || row.part.group === group) &&
      (!onlyChangedOn || row.cents !== row.part.price) &&
      words.every((word) => row.lower.includes(word));
    row.el.hidden = !show;
    if (show) found.push(row);
  }
  list.scrollTop = 0;
  counts.found = found.length;
}

function changePrices() {
  if (view.percent.trim() === "") return;
  const percent = Number(view.percent);
  if (!Number.isFinite(percent)) return;

  for (const row of found) {
    const next = Math.round((row.cents * (100 + percent)) / 100);
    setCents(row, Math.max(1, next));
  }
  countChanged();
}

function resetAll() {
  for (const row of rows) {
    if (row.cents !== row.part.price) setCents(row, row.part.price);
  }
  countChanged();
}

// Build the rows once. Each row keeps its place in the data.
const fragment = document.createDocumentFragment();
rows = parts.map(makeRow);
for (const row of rows) {
  paint(row);
  fragment.append(row.el);
}
list.append(fragment);

// Keep the screen in step with the store.
onUpdate(counts, () => {
  foundText.textContent = `Found: ${counts.found}`;
  changedText.textContent = `Changed: ${counts.changed}`;
});
onUpdate(view, applyFilter);

// Filters
search.addEventListener("input", () => {
  view.query = search.value;
});
groupSelect.addEventListener("change", () => {
  view.group = groupSelect.value;
});
onlyChangedBox.addEventListener("change", () => {
  view.onlyChanged = onlyChangedBox.checked;
});
percentInput.addEventListener("input", () => {
  view.percent = percentInput.value;
});

// Buttons above the list
changePricesButton.addEventListener("click", changePrices);
resetAllButton.addEventListener("click", resetAll);

// Each price field and Reset button in the list, through the list itself.
list.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" || !(event.target instanceof HTMLInputElement)) return;
  commitInput(rowOf(event.target));
});
list.addEventListener("change", (event) => {
  if (!(event.target instanceof HTMLInputElement)) return;
  commitInput(rowOf(event.target));
});
list.addEventListener("click", (event) => {
  if (!(event.target instanceof HTMLButtonElement)) return;
  const row = rowOf(event.target);
  setCents(row, row.part.price);
  countChanged();
});
