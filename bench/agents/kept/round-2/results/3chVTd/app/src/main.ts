import { store } from "jods";
import { parts } from "../data/parts";

// Every row is the same height, so the list can be scrolled with padding
// and only the rows near the visible part are in the page.
const ROW_HEIGHT = 44;
const OVERSCAN = 10;

const lowerNames = parts.map((part) => part.name.toLowerCase());

const state = store({
  search: "",
  group: "All",
  onlyChanged: false,
  percent: "",
  /** Current prices in cents, one per part, in the order of `parts`. */
  prices: parts.map((part) => part.price),
});

type Row = {
  li: HTMLLIElement;
  input: HTMLInputElement;
  was: HTMLSpanElement;
  reset: HTMLButtonElement;
};

const app = document.querySelector<HTMLDivElement>("#app")!;
app.innerHTML = `
  <h1>Prices of a hardware store</h1>
  <div class="row">
    <label>Search <input id="search" type="search" autocomplete="off"></label>
    <label>Group <select id="group">
      <option>All</option><option>Screws</option><option>Nuts</option><option>Hooks</option><option>Hinges</option>
    </select></label>
    <label><input id="only-changed" type="checkbox"> Only changed</label>
  </div>
  <div class="row">
    <p id="found"></p>
    <p id="changed"></p>
    <button id="reset-all" type="button">Reset all</button>
  </div>
  <div class="row">
    <label>Percent <input id="percent" type="number" step="any"></label>
    <button id="change-prices" type="button">Change prices</button>
  </div>
  <ul id="list" role="list" aria-label="Parts"></ul>
`;

const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const searchInput = $<HTMLInputElement>("#search");
const groupSelect = $<HTMLSelectElement>("#group");
const onlyChangedBox = $<HTMLInputElement>("#only-changed");
const foundText = $<HTMLParagraphElement>("#found");
const changedText = $<HTMLParagraphElement>("#changed");
const resetAllButton = $<HTMLButtonElement>("#reset-all");
const percentInput = $<HTMLInputElement>("#percent");
const changePricesButton = $<HTMLButtonElement>("#change-prices");
const list = $<HTMLUListElement>("#list");

/** Indexes into `parts` of the parts that are found now, in order. */
let found: number[] = [];
/** Rows in the page, by index into `parts`. */
const rows = new Map<number, Row>();

function dollars(cents: number): string {
  return (cents / 100).toFixed(2);
}

/** Returns the price in cents, or null if the text is not a number above 0. */
function parsePrice(text: string): number | null {
  if (!/^\s*(\d+(\.\d*)?|\.\d+)\s*$/.test(text)) return null;
  const cents = Math.round(Number(text) * 100);
  return cents > 0 ? cents : null;
}

function findParts(): number[] {
  const words = state.search.toLowerCase().split(/\s+/).filter((word) => word !== "");
  const group = state.group;
  const onlyChanged = state.onlyChanged;
  const cur = state.prices;
  const result: number[] = [];
  for (let i = 0; i < parts.length; i++) {
    if (group !== "All" && parts[i].group !== group) continue;
    if (onlyChanged && cur[i] === parts[i].price) continue;
    const name = lowerNames[i];
    if (words.every((word) => name.includes(word))) result.push(i);
  }
  return result;
}

function setPrice(i: number, cents: number) {
  if (state.prices[i] === cents) return;
  const next = state.prices.slice();
  next[i] = cents;
  state.prices = next;
}

function commit(i: number, input: HTMLInputElement) {
  const cents = parsePrice(input.value);
  if (cents !== null) setPrice(i, cents);
  input.value = dollars(state.prices[i]);
}

function createRow(i: number): Row {
  const part = parts[i];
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
  input.className = "price";
  input.setAttribute("aria-label", "Price");
  input.dataset.part = String(i);
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      commit(i, input);
    }
  });
  input.addEventListener("blur", () => commit(i, input));

  const was = document.createElement("span");
  was.className = "was";

  const reset = document.createElement("button");
  reset.type = "button";
  reset.textContent = "Reset";
  reset.hidden = true;
  reset.addEventListener("click", () => setPrice(i, part.price));

  li.append(name, group, input, was, reset);
  const row = { li, input, was, reset };
  rows.set(i, row);
  return row;
}

function viewRange(): { first: number; last: number } {
  const total = found.length;
  const maxTop = Math.max(0, total * ROW_HEIGHT - list.clientHeight);
  const top = Math.min(list.scrollTop, maxTop);
  const first = Math.max(0, Math.floor(top / ROW_HEIGHT) - OVERSCAN);
  const last = Math.min(total, Math.ceil((top + list.clientHeight) / ROW_HEIGHT) + OVERSCAN);
  return { first, last: Math.max(first, last) };
}

function renderRows() {
  const { first, last } = viewRange();
  const visible = found.slice(first, last);
  const inView = new Set(visible);

  for (const [i, row] of rows) {
    if (!inView.has(i)) {
      row.li.remove();
      rows.delete(i);
    }
  }

  list.style.paddingTop = `${first * ROW_HEIGHT}px`;
  list.style.paddingBottom = `${(found.length - last) * ROW_HEIGHT}px`;

  const cur = state.prices;
  let prev: Element | null = null;
  for (const i of visible) {
    const row = rows.get(i) ?? createRow(i);
    const expected: Element | null = prev ? prev.nextElementSibling : list.firstElementChild;
    if (row.li !== expected) list.insertBefore(row.li, expected);
    prev = row.li;

    const price = cur[i];
    const changed = price !== parts[i].price;
    // Do not overwrite what the owner is typing.
    if (row.input !== document.activeElement) row.input.value = dollars(price);
    row.was.textContent = changed ? `was $${dollars(parts[i].price)}` : "";
    row.reset.hidden = !changed;
  }
}

/** Redraws the visible rows. A focused price field that scrolls out of view is left first, so its text is saved. */
function updateView() {
  const active = document.activeElement;
  if (active instanceof HTMLInputElement && active.dataset.part !== undefined) {
    const { first, last } = viewRange();
    const i = Number(active.dataset.part);
    if (!found.slice(first, last).includes(i)) active.blur();
  }
  renderRows();
}

function refresh() {
  found = findParts();
  const cur = state.prices;
  let changed = 0;
  for (let i = 0; i < parts.length; i++) {
    if (cur[i] !== parts[i].price) changed++;
  }
  foundText.textContent = `Found: ${found.length}`;
  changedText.textContent = `Changed: ${changed}`;
  updateView();
}

/** Changing a filter starts the list at the top again. */
function changeFilter(change: () => void) {
  list.scrollTop = 0;
  change();
}

function changePrices() {
  const text = state.percent.trim();
  const percent = Number(text);
  if (text === "" || !Number.isFinite(percent)) return;
  const cur = state.prices;
  const next = cur.slice();
  for (const i of findParts()) {
    next[i] = Math.max(1, Math.round((cur[i] * (100 + percent)) / 100));
  }
  state.prices = next;
}

searchInput.addEventListener("input", () => {
  changeFilter(() => {
    state.search = searchInput.value;
  });
});
groupSelect.addEventListener("change", () => {
  changeFilter(() => {
    state.group = groupSelect.value;
  });
});
onlyChangedBox.addEventListener("change", () => {
  changeFilter(() => {
    state.onlyChanged = onlyChangedBox.checked;
  });
});
percentInput.addEventListener("input", () => {
  state.percent = percentInput.value;
});
changePricesButton.addEventListener("click", changePrices);
resetAllButton.addEventListener("click", () => {
  state.prices = parts.map((part) => part.price);
});

let frame = 0;
list.addEventListener("scroll", () => {
  if (frame) return;
  frame = requestAnimationFrame(() => {
    frame = 0;
    updateView();
  });
});
window.addEventListener("resize", updateView);

// Runs now, and again after each change to the state that refresh() reads.
state.subscribe(refresh);
