import { store } from "jods";
import { parts } from "../data/parts";

// Prices in cents. `original` is the price from the data, `prices` is the current one.
const original: number[] = parts.map(p => p.price);
const prices: number[] = original.slice();
const lowerNames: string[] = parts.map(p => p.name.toLowerCase());

function el<T extends Element>(selector: string): T {
  const node = document.querySelector<T>(selector);
  if (!node) throw new Error(`Missing element ${selector}`);
  return node;
}

const searchBox = el<HTMLInputElement>("#search");
const groupBox = el<HTMLSelectElement>("#group");
const onlyChangedBox = el<HTMLInputElement>("#only-changed");
const percentBox = el<HTMLInputElement>("#percent");
const changePricesButton = el<HTMLButtonElement>("#change-prices");
const resetAllButton = el<HTMLButtonElement>("#reset-all");
const foundLabel = el<HTMLElement>("#found");
const changedLabel = el<HTMLElement>("#changed");
const list = el<HTMLUListElement>("#parts");

const counts = store({ found: parts.length, changed: 0 });
counts.subscribe(() => {
  foundLabel.textContent = `Found: ${counts.found}`;
  changedLabel.textContent = `Changed: ${counts.changed}`;
});

type Row = {
  li: HTMLLIElement;
  input: HTMLInputElement;
  was: HTMLSpanElement;
  reset: HTMLButtonElement;
};
const rows: Row[] = [];

// Indexes of the parts that are found now, in the order of the data.
let found: number[] = [];

function dollars(cents: number): string {
  return (cents / 100).toFixed(2);
}

/** Reads "3.20", "3", "$3.5". Returns cents, or null if it is not a number above 0. */
function parseDollars(raw: string): number | null {
  const s = raw.trim().replace(/^\$/, "").trim();
  if (!/^(\d+\.?\d*|\.\d+)$/.test(s)) return null;
  const cents = Math.round(Number(s) * 100);
  return cents > 0 ? cents : null;
}

/** Reads "10", "-2.5", "+3". Returns null if the field is empty or not a number. */
function parsePercent(raw: string): number | null {
  const s = raw.trim();
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(s)) return null;
  return Number(s);
}

function indexOfRow(node: Element): number {
  const li = node.closest("li");
  return li ? Number(li.dataset.index) : -1;
}

// Build all rows once. Later only their content and visibility change, so the list keeps its scroll position.
const fragment = document.createDocumentFragment();
parts.forEach((part, i) => {
  const li = document.createElement("li");
  li.setAttribute("role", "listitem");
  li.dataset.index = String(i);

  const name = document.createElement("span");
  name.className = "name";
  name.textContent = part.name;

  const group = document.createElement("span");
  group.className = "group";
  group.textContent = part.group;

  const input = document.createElement("input");
  input.type = "text";
  input.inputMode = "decimal";
  const label = document.createElement("label");
  label.append("Price ", input);

  const was = document.createElement("span");
  was.className = "was";

  const reset = document.createElement("button");
  reset.type = "button";
  reset.textContent = "Reset";

  li.append(name, " ", group, " $", label, " ", was, " ", reset);
  rows.push({ li, input, was, reset });
  fragment.append(li);
});
list.append(fragment);
parts.forEach((_, i) => refreshRow(i));

/** Shows the current price of one part, and whether it is changed. */
function refreshRow(i: number) {
  const row = rows[i];
  const text = dollars(prices[i]);
  if (row.input.value !== text) row.input.value = text;
  const changed = prices[i] !== original[i];
  row.was.textContent = `was $${dollars(original[i])}`;
  row.was.hidden = !changed;
  row.reset.hidden = !changed;
}

/** Shows the parts that match the search, group and "Only changed". Does not touch the scroll position. */
function applyFilter() {
  const words = searchBox.value.toLowerCase().split(/\s+/).filter(w => w !== "");
  const group = groupBox.value;
  const onlyChanged = onlyChangedBox.checked;
  const next: number[] = [];
  for (let i = 0; i < parts.length; i++) {
    let ok = (group === "All" || parts[i].group === group) && (!onlyChanged || prices[i] !== original[i]);
    for (let w = 0; ok && w < words.length; w++) {
      if (!lowerNames[i].includes(words[w])) ok = false;
    }
    const row = rows[i];
    if (row.li.hidden !== !ok) row.li.hidden = !ok;
    if (ok) next.push(i);
  }
  found = next;
  counts.found = found.length;
}

function countChanged() {
  let n = 0;
  for (let i = 0; i < parts.length; i++) {
    if (prices[i] !== original[i]) n++;
  }
  counts.changed = n;
}

/** After prices change: the list keeps its scroll position. */
function afterPriceChange() {
  const top = list.scrollTop;
  applyFilter();
  countChanged();
  list.scrollTop = top;
}

/** After search, group or "Only changed" change: the list starts at the top. */
function onFilterChange() {
  applyFilter();
  list.scrollTop = 0;
}

function commitPrice(i: number, input: HTMLInputElement) {
  const cents = parseDollars(input.value);
  if (cents !== null) prices[i] = cents;
  // An invalid value puts back the price from before.
  refreshRow(i);
  afterPriceChange();
}

function resetPart(i: number) {
  prices[i] = original[i];
  refreshRow(i);
  afterPriceChange();
}

list.addEventListener("change", e => {
  if (!(e.target instanceof HTMLInputElement)) return;
  const i = indexOfRow(e.target);
  if (i >= 0) commitPrice(i, e.target);
});

list.addEventListener("keydown", e => {
  if (e.key !== "Enter" || !(e.target instanceof HTMLInputElement)) return;
  const i = indexOfRow(e.target);
  if (i >= 0) commitPrice(i, e.target);
});

list.addEventListener("click", e => {
  if (!(e.target instanceof HTMLButtonElement)) return;
  const i = indexOfRow(e.target);
  if (i >= 0) resetPart(i);
});

searchBox.addEventListener("input", onFilterChange);
groupBox.addEventListener("change", onFilterChange);
onlyChangedBox.addEventListener("change", onFilterChange);

changePricesButton.addEventListener("click", () => {
  const percent = parsePercent(percentBox.value);
  if (percent === null) return;
  for (const i of found) {
    // Rounded to the cent, and never below one cent.
    prices[i] = Math.max(1, Math.round((prices[i] * (100 + percent)) / 100));
    refreshRow(i);
  }
  afterPriceChange();
});

resetAllButton.addEventListener("click", () => {
  for (let i = 0; i < parts.length; i++) {
    if (prices[i] !== original[i]) {
      prices[i] = original[i];
      refreshRow(i);
    }
  }
  afterPriceChange();
});

applyFilter();
countChanged();
