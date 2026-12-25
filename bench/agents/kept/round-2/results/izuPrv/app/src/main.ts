import { store } from "jods";
import { batch } from "jods/batch";
import { parts } from "../data/parts";

/** Height of one row in px. Must match `.row` in style.css. */
const ROW = 40;
/** Extra rows drawn above and below the visible part of the list. */
const OVERSCAN = 10;

const GROUPS = ["All", "Screws", "Nuts", "Hooks", "Hinges"];

// Names and groups never change, so they are kept outside the store.
const names = parts.map((p) => p.name);
const lowerNames = names.map((n) => n.toLowerCase());
const partGroups = parts.map((p) => p.group);

// Prices are in cents. `base` is the price from the data.
const shop = store({
  search: "",
  group: "All",
  onlyChanged: false,
  items: parts.map((p) => ({ base: p.price, price: p.price })),
});

// ---------- helpers ----------

function money(cents: number): string {
  return (cents / 100).toFixed(2);
}

/** "3.20" or "$3.20" -> cents. Null if not a number above 0 (at least one cent). */
function parsePrice(text: string): number | null {
  const t = text.trim().replace(/^\$\s*/, "");
  if (!/^(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const cents = Math.round(Number(t) * 100);
  return cents >= 1 ? cents : null;
}

/** "10" or "-2.5" -> number. Null if not a number. */
function parsePercent(text: string): number | null {
  const t = text.trim();
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  return Number(t);
}

// ---------- page ----------

const app = document.querySelector<HTMLDivElement>("#app")!;
app.innerHTML = `
  <h1>Prices of a hardware store</h1>
  <div class="controls">
    <label for="search">Search</label>
    <input id="search" type="search" autocomplete="off" />
    <label for="group">Group</label>
    <select id="group">
      ${GROUPS.map((g) => `<option>${g}</option>`).join("")}
    </select>
    <input id="only" type="checkbox" />
    <label for="only">Only changed</label>
  </div>
  <div class="bulk">
    <label for="percent">Percent</label>
    <input id="percent" type="number" step="any" />
    <button id="apply" type="button">Change prices</button>
    <button id="resetAll" type="button">Reset all</button>
  </div>
  <p id="found"></p>
  <p id="changed"></p>
  <ul id="list" role="list" aria-label="Parts">
    <li id="top" class="spacer" aria-hidden="true"></li>
    <li id="bottom" class="spacer" aria-hidden="true"></li>
  </ul>
`;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const search = $<HTMLInputElement>("search");
const group = $<HTMLSelectElement>("group");
const only = $<HTMLInputElement>("only");
const percent = $<HTMLInputElement>("percent");
const apply = $<HTMLButtonElement>("apply");
const resetAll = $<HTMLButtonElement>("resetAll");
const found = $<HTMLParagraphElement>("found");
const changed = $<HTMLParagraphElement>("changed");
const list = $<HTMLUListElement>("list");
const topSpacer = $<HTMLLIElement>("top");
const bottomSpacer = $<HTMLLIElement>("bottom");

// ---------- rows ----------

type Row = {
  li: HTMLLIElement;
  input: HTMLInputElement;
  was: HTMLSpanElement;
  reset: HTMLButtonElement;
};

/** Rows on screen, by item index. */
const rows = new Map<number, Row>();

/** Item indexes that match the filters now, in data order. */
let view: number[] = [];

/** Write the typed price if it is valid, then show the price the part has now. */
function commit(i: number, input: HTMLInputElement) {
  const cents = parsePrice(input.value);
  const it = shop.items[i];
  if (cents !== null && cents !== it.price) it.price = cents;
  input.value = money(shop.items[i].price);
}

function makeRow(i: number): Row {
  const li = document.createElement("li");
  li.className = "row";

  const name = document.createElement("span");
  name.className = "name";
  name.textContent = names[i];

  const groupCell = document.createElement("span");
  groupCell.className = "group";
  groupCell.textContent = partGroups[i];

  const input = document.createElement("input");
  input.type = "text";
  input.inputMode = "decimal";
  input.className = "price";
  input.setAttribute("aria-label", "Price");
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") commit(i, input);
  });
  input.addEventListener("blur", () => commit(i, input));

  const was = document.createElement("span");
  was.className = "was";

  const reset = document.createElement("button");
  reset.type = "button";
  reset.textContent = "Reset";
  reset.addEventListener("click", () => {
    const it = shop.items[i];
    if (it.price !== it.base) it.price = it.base;
  });

  li.append(name, groupCell, input, was, reset);
  return { li, input, was, reset };
}

function updateRow(i: number, row: Row) {
  const it = shop.items[i];
  const isChanged = it.price !== it.base;
  row.li.classList.toggle("changed", isChanged);
  // Do not overwrite the field the owner is typing in.
  if (document.activeElement !== row.input) row.input.value = money(it.price);
  row.was.textContent = isChanged ? `was $${money(it.base)}` : "";
  row.reset.hidden = !isChanged;
}

/** Draw only the rows that are near the visible part of the list. */
function renderRows() {
  const n = view.length;
  const visible = Math.ceil(list.clientHeight / ROW) + 1;
  const first = Math.min(n, Math.max(0, Math.floor(list.scrollTop / ROW) - OVERSCAN));
  const last = Math.min(n, first + visible + 2 * OVERSCAN);

  const wanted = new Set<number>();
  for (let j = first; j < last; j++) wanted.add(view[j]);
  for (const [i, row] of rows) {
    if (!wanted.has(i)) {
      row.li.remove();
      rows.delete(i);
    }
  }

  // The spacers stand in for the rows above and below, so the scrollbar has the full height.
  topSpacer.style.height = `${first * ROW}px`;
  bottomSpacer.style.height = `${(n - last) * ROW}px`;

  // Keep rows that are already in place where they are. Moving a focused row would lose focus.
  let prev: Element = topSpacer;
  for (let j = first; j < last; j++) {
    const i = view[j];
    let row = rows.get(i);
    if (!row) {
      row = makeRow(i);
      rows.set(i, row);
    }
    if (prev.nextElementSibling !== row.li) prev.after(row.li);
    updateRow(i, row);
    prev = row.li;
  }
}

/** Find the parts that match the filters, and count the changed ones. */
function refresh() {
  const words = shop.search.toLowerCase().split(/\s+/).filter(Boolean);
  const selectedGroup = shop.group;
  const onlyChanged = shop.onlyChanged;

  const next: number[] = [];
  let changedCount = 0;
  const count = shop.items.length;
  for (let i = 0; i < count; i++) {
    const it = shop.items[i];
    const isChanged = it.price !== it.base;
    if (isChanged) changedCount++;
    if (onlyChanged && !isChanged) continue;
    if (selectedGroup !== "All" && partGroups[i] !== selectedGroup) continue;
    if (words.length > 0 && !words.every((w) => lowerNames[i].includes(w))) continue;
    next.push(i);
  }

  view = next;
  found.textContent = `Found: ${view.length}`;
  changed.textContent = `Changed: ${changedCount}`;
  renderRows();
}

// ---------- events ----------

/** The list starts at the top when the filters change. Set the scroll first, so the redraw uses it. */
function changeFilter(change: () => void) {
  list.scrollTop = 0;
  change();
}

search.addEventListener("input", () => changeFilter(() => (shop.search = search.value)));
group.addEventListener("change", () => changeFilter(() => (shop.group = group.value)));
only.addEventListener("change", () => changeFilter(() => (shop.onlyChanged = only.checked)));

apply.addEventListener("click", () => {
  const p = parsePercent(percent.value);
  if (p === null) return;
  // Copy the list first, so it does not change while the prices change.
  const targets = view.slice();
  batch(shop, () => {
    for (const i of targets) {
      const it = shop.items[i];
      const next = Math.round(Number(((it.price * (100 + p)) / 100).toFixed(6)));
      it.price = Math.max(1, next);
    }
  });
});

resetAll.addEventListener("click", () => {
  batch(shop, () => {
    for (let i = 0; i < shop.items.length; i++) {
      const it = shop.items[i];
      if (it.price !== it.base) it.price = it.base;
    }
  });
});

list.addEventListener("scroll", renderRows);
window.addEventListener("resize", renderRows);

shop.subscribe(refresh);
