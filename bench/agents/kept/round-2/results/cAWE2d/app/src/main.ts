import { store, onUpdate } from "jods";
import { parts, type Part } from "../data/parts";

/** Height of one row in pixels. Must match `#parts li` in style.css. */
const ROW_HEIGHT = 44;
/** Extra rows drawn above and below the visible part, so fast scrolling shows no gap. */
const OVERSCAN = 5;

/** The name of each part in lower case, made once, so that searching stays fast. */
const lowerNames = parts.map((p) => p.name.toLowerCase());

const state = store({
  search: "",
  group: "All",
  onlyChanged: false,
  /**
   * New prices in cents, by part id. Only parts whose price is not the one from the data.
   * It is always replaced as a whole, never changed inside, so that the store notices.
   */
  changed: {} as Record<string, number>,
});

function byId<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing #${id}`);
  return element as T;
}

const searchInput = byId<HTMLInputElement>("search");
const groupSelect = byId<HTMLSelectElement>("group");
const onlyChangedBox = byId<HTMLInputElement>("only-changed");
const percentInput = byId<HTMLInputElement>("percent");
const changePricesButton = byId<HTMLButtonElement>("change-prices");
const resetAllButton = byId<HTMLButtonElement>("reset-all");
const foundOut = byId<HTMLSpanElement>("found");
const changedOut = byId<HTMLSpanElement>("changed-count");
const scroller = byId<HTMLDivElement>("scroller");
const list = byId<HTMLUListElement>("parts");

/** Formats cents as the text of a price, such as `3.20`. */
function fmt(cents: number): string {
  return (cents / 100).toFixed(2);
}

/** Reads a price in dollars, such as `3.20` or `$3.2`. Returns cents, or null if it is not a number above 0. */
function parseCents(text: string): number | null {
  const s = text.trim().replace(/^\$/, "").trim();
  if (s === "") return null;
  const dollars = Number(s);
  const cents = Math.round(dollars * 100);
  if (!Number.isFinite(dollars) || !Number.isSafeInteger(cents) || cents <= 0) return null;
  return cents;
}

/** Reads the percent field, such as `10` or `-2.5`. Returns null if it is empty or not usable. */
function parsePercent(): number | null {
  const s = percentInput.value.trim();
  if (s === "") return null;
  const percent = Number(s);
  if (!Number.isFinite(percent) || percent <= -100 || percent > 1e6) return null;
  return percent;
}

/** Indexes into `parts` of the parts that are found now, in the order of the data. */
function found(): number[] {
  const changed = state.changed;
  const group = state.group;
  const onlyChanged = state.onlyChanged;
  const words = state.search.toLowerCase().split(/\s+/).filter((w) => w !== "");
  const result: number[] = [];
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (group !== "All" && p.group !== group) continue;
    if (onlyChanged && changed[p.id] === undefined) continue;
    const name = lowerNames[i];
    if (words.every((w) => name.includes(w))) result.push(i);
  }
  return result;
}

/** The price a part has now. */
function priceOf(p: Part): number {
  return state.changed[p.id] ?? p.price;
}

/** Sets a part's price. A price equal to the one from the data is not kept as a change. */
function setPrice(p: Part, cents: number): void {
  const next = { ...state.changed };
  if (cents === p.price) delete next[p.id];
  else next[p.id] = cents;
  state.changed = next;
}

/** Applies the owner's typed price to a part, or shows the old price again if it is not valid. */
function commit(p: Part, input: HTMLInputElement): void {
  const cents = parseCents(input.value);
  if (cents === null) {
    input.value = fmt(priceOf(p));
    return;
  }
  if (cents !== priceOf(p)) setPrice(p, cents);
  input.value = fmt(cents);
}

/** Changes the price of every part that is found now. */
function changePrices(percent: number): void {
  const next = { ...state.changed };
  for (const i of found()) {
    const p = parts[i];
    const current = next[p.id] ?? p.price;
    const cents = Math.max(1, Math.round((current * (100 + percent)) / 100 + 1e-9));
    if (cents === p.price) delete next[p.id];
    else next[p.id] = cents;
  }
  state.changed = next;
}

type Row = {
  li: HTMLLIElement;
  input: HTMLInputElement;
  was: HTMLSpanElement;
  reset: HTMLButtonElement;
};

/** The rows on the screen, by index into `parts`. */
const rows = new Map<number, Row>();

function makeRow(index: number): Row {
  const p = parts[index];

  const li = document.createElement("li");

  const name = document.createElement("span");
  name.className = "name";
  name.textContent = p.name;

  const group = document.createElement("span");
  group.className = "group";
  group.textContent = p.group;

  const dollar = document.createElement("span");
  dollar.textContent = "$";

  const input = document.createElement("input");
  input.type = "text";
  input.inputMode = "decimal";
  input.className = "price";
  input.autocomplete = "off";
  input.setAttribute("aria-label", "Price");

  const was = document.createElement("span");
  was.className = "was";
  was.textContent = `was $${fmt(p.price)}`;

  const reset = document.createElement("button");
  reset.type = "button";
  reset.textContent = "Reset";

  li.append(name, group, dollar, input, was, reset);

  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      commit(p, input);
    }
  });
  input.addEventListener("blur", () => commit(p, input));
  reset.addEventListener("click", () => setPrice(p, p.price));

  return { li, input, was, reset };
}

function updateRow(row: Row, index: number, changed: Record<string, number>): void {
  const p = parts[index];
  const current = changed[p.id];
  const isChanged = current !== undefined;
  // Do not overwrite what the owner is typing right now.
  if (document.activeElement !== row.input) row.input.value = fmt(current ?? p.price);
  row.li.classList.toggle("changed", isChanged);
  row.was.hidden = !isChanged;
  row.reset.hidden = !isChanged;
}

/** Draws the status and the rows on the screen. Only the rows that can be seen are kept in the page. */
function render(): void {
  const changed = state.changed;
  const shown = found();

  foundOut.textContent = `Found: ${shown.length}`;
  changedOut.textContent = `Changed: ${Object.keys(changed).length}`;

  // The list is as tall as all found parts, so the scroll bar is right.
  list.style.height = `${shown.length * ROW_HEIGHT}px`;

  const top = scroller.scrollTop;
  const first = Math.max(0, Math.floor(top / ROW_HEIGHT) - OVERSCAN);
  const last = Math.min(shown.length, Math.ceil((top + scroller.clientHeight) / ROW_HEIGHT) + OVERSCAN);

  const wanted = new Set<number>();
  for (let pos = first; pos < last; pos++) {
    const index = shown[pos];
    wanted.add(index);
    let row = rows.get(index);
    if (!row) {
      row = makeRow(index);
      rows.set(index, row);
      list.append(row.li);
    }
    row.li.style.top = `${pos * ROW_HEIGHT}px`;
    row.li.setAttribute("aria-posinset", String(pos + 1));
    row.li.setAttribute("aria-setsize", String(shown.length));
    updateRow(row, index, changed);
  }

  // Remove rows that are not on the screen, but never the one the owner is typing in.
  for (const [index, row] of rows) {
    if (!wanted.has(index) && !row.li.contains(document.activeElement)) {
      row.li.remove();
      rows.delete(index);
    }
  }
}

let frame = 0;
scroller.addEventListener("scroll", () => {
  if (frame === 0) {
    frame = requestAnimationFrame(() => {
      frame = 0;
      render();
    });
  }
});
window.addEventListener("resize", render);

searchInput.addEventListener("input", () => {
  scroller.scrollTop = 0;
  state.search = searchInput.value;
});
groupSelect.addEventListener("change", () => {
  scroller.scrollTop = 0;
  state.group = groupSelect.value;
});
onlyChangedBox.addEventListener("change", () => {
  scroller.scrollTop = 0;
  state.onlyChanged = onlyChangedBox.checked;
});

changePricesButton.addEventListener("click", () => {
  const percent = parsePercent();
  if (percent === null) return;
  changePrices(percent);
});

resetAllButton.addEventListener("click", () => {
  state.changed = {};
});

// Runs now, and again after every change of the state.
onUpdate(state, () => render());
