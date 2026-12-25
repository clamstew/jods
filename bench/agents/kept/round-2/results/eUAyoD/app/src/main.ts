import { store } from "jods";
import { batch } from "jods/batch";
import { parts } from "../data/parts";

// ---------- helpers ----------

function byId<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing #${id}`);
  return el as T;
}

function make<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text = ""
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  el.className = className;
  el.textContent = text;
  return el;
}

/** Cents to the text shown in a price field, such as 320 -> "3.20". */
function fmt(cents: number): string {
  return (cents / 100).toFixed(2);
}

/** Round a value that is already in cents to a whole cent. */
function roundCents(x: number): number {
  return Math.round(Number(x.toFixed(6)));
}

/** Text typed into a price field to cents, or null if it is not a number above 0. */
function parsePrice(text: string): number | null {
  const s = text.trim().replace(/^\$/, "");
  if (!/^(\d+(\.\d*)?|\.\d+)$/.test(s)) return null;
  const cents = roundCents(Number(s) * 100);
  return cents > 0 && Number.isSafeInteger(cents) ? cents : null;
}

// ---------- page ----------

const app = byId<HTMLDivElement>("app");
app.innerHTML = `
<h1>Prices of a hardware store</h1>
<div class="bar">
  <label for="search">Search</label>
  <input id="search" type="text" autocomplete="off">
  <label for="group">Group</label>
  <select id="group">
    <option value="All">All</option>
    <option value="Screws">Screws</option>
    <option value="Nuts">Nuts</option>
    <option value="Hooks">Hooks</option>
    <option value="Hinges">Hinges</option>
  </select>
  <label><input id="only-changed" type="checkbox"> Only changed</label>
</div>
<div class="bar">
  <label for="percent">Percent</label>
  <input id="percent" type="number" step="any">
  <button id="apply-percent" type="button">Change prices</button>
  <button id="reset-all" type="button">Reset all</button>
</div>
<p id="found"></p>
<p id="changed"></p>
<ul id="parts" role="list" aria-label="Parts"></ul>
`;

const searchInput = byId<HTMLInputElement>("search");
const groupSelect = byId<HTMLSelectElement>("group");
const onlyChangedBox = byId<HTMLInputElement>("only-changed");
const percentInput = byId<HTMLInputElement>("percent");
const applyButton = byId<HTMLButtonElement>("apply-percent");
const resetAllButton = byId<HTMLButtonElement>("reset-all");
const foundText = byId<HTMLParagraphElement>("found");
const changedText = byId<HTMLParagraphElement>("changed");
const list = byId<HTMLUListElement>("parts");

// Plain data that never changes: the original price (base) and a lowercase name for searching.
const names = parts.map((p) => p.name.toLowerCase());

// Everything that changes lives in the store. price[i] is the current price in cents of parts[i].
const state = store({
  query: "",
  group: "All",
  onlyChanged: false,
  price: parts.map((p) => p.price),
});

/** Returns a test for "is this part found now", using the state at the moment of the call. */
function makeFilter(): (i: number, price: number) => boolean {
  const words = state.query.toLowerCase().split(/\s+/).filter((w) => w !== "");
  const group = state.group;
  const onlyChanged = state.onlyChanged;
  return (i, price) => {
    if (group !== "All" && parts[i].group !== group) return false;
    if (onlyChanged && price === parts[i].price) return false;
    return words.every((w) => names[i].includes(w));
  };
}

// Build all rows once. Filtering only toggles `hidden`, so the DOM never gets rebuilt.
type Row = {
  li: HTMLLIElement;
  input: HTMLInputElement;
  was: HTMLSpanElement;
  reset: HTMLButtonElement;
};
const rows: Row[] = [];
const fragment = document.createDocumentFragment();

parts.forEach((part, i) => {
  const li = document.createElement("li");
  li.setAttribute("role", "listitem");
  li.dataset.index = String(i);

  const input = document.createElement("input");
  input.type = "text";
  input.className = "price";
  input.setAttribute("inputmode", "decimal");
  input.setAttribute("aria-label", "Price");
  input.value = fmt(part.price);

  const was = make("span", "was");
  was.hidden = true;

  const reset = make("button", "reset", "Reset");
  reset.type = "button";
  reset.hidden = true;

  li.append(make("span", "name", part.name), make("span", "group", part.group), input, was, reset);
  rows.push({ li, input, was, reset });
  fragment.append(li);
});
list.append(fragment);

/** Show the current state on the page. Runs after every change to the store. */
function render(): void {
  const show = makeFilter();
  let found = 0;
  let changed = 0;

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const price = state.price[i];
    const base = parts[i].price;
    const isChanged = price !== base;
    const visible = show(i, price);

    if (isChanged) changed++;
    if (visible) found++;
    if (row.li.hidden === visible) row.li.hidden = !visible;

    // Do not overwrite a field the owner is typing in.
    const text = fmt(price);
    if (row.input.value !== text && document.activeElement !== row.input) {
      row.input.value = text;
    }

    const wasText = isChanged ? `was $${fmt(base)}` : "";
    if (row.was.textContent !== wasText) row.was.textContent = wasText;
    row.was.hidden = !isChanged;
    row.reset.hidden = !isChanged;
  }

  foundText.textContent = `Found: ${found}`;
  changedText.textContent = `Changed: ${changed}`;
}

state.subscribe(render); // also runs once now

// ---------- events ----------

function indexOf(el: Element): number {
  const li = el.closest("li");
  if (!li) throw new Error("Not inside a part");
  return Number(li.dataset.index);
}

/** Apply a typed price to one part. Invalid text brings back the price from before. */
function commit(input: HTMLInputElement): void {
  const i = indexOf(input);
  const cents = parsePrice(input.value);
  if (cents !== null && cents !== state.price[i]) state.price[i] = cents;
  input.value = fmt(state.price[i]);
}

searchInput.addEventListener("input", () => {
  state.query = searchInput.value;
  list.scrollTop = 0;
});

groupSelect.addEventListener("change", () => {
  state.group = groupSelect.value;
  list.scrollTop = 0;
});

onlyChangedBox.addEventListener("change", () => {
  state.onlyChanged = onlyChangedBox.checked;
  list.scrollTop = 0;
});

list.addEventListener("change", (e) => {
  const target = e.target;
  if (target instanceof HTMLInputElement && target.classList.contains("price")) commit(target);
});

list.addEventListener("keydown", (e) => {
  const target = e.target;
  if (e.key === "Enter" && target instanceof HTMLInputElement && target.classList.contains("price")) {
    commit(target);
  }
});

list.addEventListener("click", (e) => {
  const target = e.target;
  if (target instanceof HTMLButtonElement && target.classList.contains("reset")) {
    const i = indexOf(target);
    state.price[i] = parts[i].price;
  }
});

applyButton.addEventListener("click", () => {
  const text = percentInput.value.trim();
  if (text === "") return;
  const percent = Number(text);
  if (!Number.isFinite(percent) || percent <= -100) return;

  const show = makeFilter();
  batch(state, () => {
    for (let i = 0; i < parts.length; i++) {
      const price = state.price[i];
      if (!show(i, price)) continue;
      const next = Math.max(1, roundCents((price * (100 + percent)) / 100));
      if (Number.isSafeInteger(next) && next !== price) state.price[i] = next;
    }
  });
});

resetAllButton.addEventListener("click", () => {
  batch(state, () => {
    for (let i = 0; i < parts.length; i++) {
      if (state.price[i] !== parts[i].price) state.price[i] = parts[i].price;
    }
  });
});
