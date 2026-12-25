import { store } from "jods";
import { parts } from "../data/parts";

// Each row is this tall in pixels. Only the rows near the view are in the page.
const ROW_H = 48;
const OVERSCAN = 8;

// Prices in cents. `original` is the price from the data, `prices` the current one.
const original: number[] = parts.map(p => p.price);
const prices: number[] = original.slice();
const lowerNames: string[] = parts.map(p => p.name.toLowerCase());

// Search, group and "only changed". When one of them changes, the list starts at the top.
const ui = store({ query: "", group: "All", onlyChanged: false });

function byId<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing #${id}`);
  return el as T;
}

const searchEl = byId<HTMLInputElement>("search");
const groupEl = byId<HTMLSelectElement>("group");
const onlyEl = byId<HTMLInputElement>("only-changed");
const percentEl = byId<HTMLInputElement>("percent");
const applyBtn = byId<HTMLButtonElement>("apply-percent");
const resetAllBtn = byId<HTMLButtonElement>("reset-all");
const foundEl = byId<HTMLElement>("found");
const changedEl = byId<HTMLElement>("changed");
const scroller = byId<HTMLElement>("scroller");
const list = byId<HTMLUListElement>("parts");

/** Indexes into `parts` of the parts that are found now, in the order of the data. */
let visible: number[] = [];
let changedCount = 0;

function fmt(cents: number): string {
  return (cents / 100).toFixed(2);
}

/** Returns cents for text such as `3.20`, or null if it is not a number above 0. */
function parsePrice(text: string): number | null {
  const t = text.trim();
  if (!/^(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const cents = Math.round(Number(t) * 100 + 1e-9);
  return cents >= 1 ? cents : null;
}

function computeVisible(): void {
  const words = ui.query.toLowerCase().split(/\s+/).filter(w => w !== "");
  const group = ui.group;
  const onlyChanged = ui.onlyChanged;
  const next: number[] = [];
  let changed = 0;
  for (let i = 0; i < parts.length; i++) {
    const isChanged = prices[i] !== original[i];
    if (isChanged) changed++;
    if (onlyChanged && !isChanged) continue;
    if (group !== "All" && parts[i].group !== group) continue;
    const name = lowerNames[i];
    if (!words.every(w => name.includes(w))) continue;
    next.push(i);
  }
  visible = next;
  changedCount = changed;
}

type Row = {
  li: HTMLLIElement;
  input: HTMLInputElement;
  was: HTMLSpanElement;
  reset: HTMLButtonElement;
};

/** Rows in the page, by part index. */
const rows = new Map<number, Row>();

function commitPrice(i: number, input: HTMLInputElement): void {
  const cents = parsePrice(input.value);
  if (cents !== null) prices[i] = cents;
  input.value = fmt(prices[i]);
  if (input.isConnected) {
    refresh(false);
  } else {
    // The row is being removed from the page; update after the current work is done.
    queueMicrotask(() => refresh(false));
  }
}

function makeRow(i: number): Row {
  const li = document.createElement("li");
  li.className = "row";
  li.setAttribute("role", "listitem");

  const name = document.createElement("span");
  name.className = "name";
  name.textContent = parts[i].name;

  const group = document.createElement("span");
  group.className = "group";
  group.textContent = parts[i].group;

  const input = document.createElement("input");
  input.type = "text";
  input.inputMode = "decimal";
  input.className = "price";
  input.setAttribute("aria-label", "Price");
  input.addEventListener("keydown", e => {
    if (e.key === "Enter") commitPrice(i, input);
  });
  input.addEventListener("blur", () => commitPrice(i, input));

  const was = document.createElement("span");
  was.className = "was";

  const reset = document.createElement("button");
  reset.type = "button";
  reset.textContent = "Reset";
  reset.addEventListener("click", () => {
    prices[i] = original[i];
    refresh(false);
  });

  li.append(name, group, input, was, reset);
  return { li, input, was, reset };
}

function updateRow(i: number, row: Row): void {
  const changed = prices[i] !== original[i];
  const value = fmt(prices[i]);
  // Do not replace what the owner is typing in this field.
  if (row.input !== document.activeElement && row.input.value !== value) {
    row.input.value = value;
  }
  row.was.textContent = `was $${fmt(original[i])}`;
  row.was.hidden = !changed;
  row.reset.hidden = !changed;
  row.li.classList.toggle("changed", changed);
}

/** Puts the rows that are in view in the page, and removes the others. */
function renderRows(): void {
  const top = scroller.scrollTop;
  const first = Math.max(0, Math.floor(top / ROW_H) - OVERSCAN);
  const last = Math.min(visible.length - 1, Math.ceil((top + scroller.clientHeight) / ROW_H) + OVERSCAN);

  const wanted = new Set<number>();
  for (let p = first; p <= last; p++) {
    const i = visible[p];
    wanted.add(i);
    let row = rows.get(i);
    if (!row) {
      row = makeRow(i);
      rows.set(i, row);
      list.append(row.li);
    }
    row.li.style.top = `${p * ROW_H}px`;
    updateRow(i, row);
  }

  for (const [i, row] of rows) {
    if (!wanted.has(i)) {
      row.li.remove();
      rows.delete(i);
    }
  }
}

/** Works out what is found, shows the counts and the rows. `resetTop` starts the list at the top. */
function refresh(resetTop: boolean): void {
  computeVisible();
  list.style.height = `${visible.length * ROW_H}px`;
  if (resetTop) scroller.scrollTop = 0;
  foundEl.textContent = `Found: ${visible.length}`;
  changedEl.textContent = `Changed: ${changedCount}`;
  renderRows();
}

searchEl.addEventListener("input", () => {
  ui.query = searchEl.value;
});
groupEl.addEventListener("change", () => {
  ui.group = groupEl.value;
});
onlyEl.addEventListener("change", () => {
  ui.onlyChanged = onlyEl.checked;
});

// Runs now, and after each change of the three filters above.
ui.subscribe(() => refresh(true));

applyBtn.addEventListener("click", () => {
  const text = percentEl.value.trim();
  const pct = Number(text);
  // Empty, not a number, or a drop of 100% or more: nothing changes.
  if (text === "" || !Number.isFinite(pct) || pct <= -100) return;

  // Percent in thousandths, so the arithmetic stays in whole numbers.
  const scale = 100000 + Math.round(pct * 1000);
  for (const i of visible) {
    // Rounds half up to the cent, and never goes below 1 cent.
    prices[i] = Math.max(1, Math.floor((prices[i] * scale + 50000) / 100000));
  }
  refresh(false);
});

resetAllBtn.addEventListener("click", () => {
  for (let i = 0; i < parts.length; i++) prices[i] = original[i];
  refresh(false);
});

scroller.addEventListener("scroll", () => renderRows());
window.addEventListener("resize", () => renderRows());
