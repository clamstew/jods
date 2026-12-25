import { store } from "jods";
import { parts } from "../data/parts";

/** Height of one row in pixels. Rows are fixed height so the list can be windowed. */
const ROW_H = 40;
/** Extra rows drawn above and below the visible area. */
const OVERSCAN = 8;

/**
 * UI state. `changes` maps a part id to its new price in cents.
 * A part is only in `changes` while its price differs from the data.
 */
const ui = store({
  query: "",
  group: "All",
  onlyChanged: false,
  changes: {} as Record<string, number>,
});

const lowerNames = parts.map((p) => p.name.toLowerCase());
const groupNames = ["All", ...new Set(parts.map((p) => p.group))];

const app = document.querySelector<HTMLDivElement>("#app")!;
app.innerHTML = `
  <h1>Prices of a hardware store</h1>
  <div class="controls">
    <label>Search <input id="search" type="search" autocomplete="off"></label>
    <label>Group <select id="group">${groupNames.map((g) => `<option>${g}</option>`).join("")}</select></label>
    <label><input id="only-changed" type="checkbox"> Only changed</label>
  </div>
  <div class="controls">
    <label>Percent <input id="percent" type="number" step="any"></label>
    <button id="change-prices" type="button">Change prices</button>
    <button id="reset-all" type="button">Reset all</button>
  </div>
  <p id="found"></p>
  <p id="changed"></p>
  <div id="scroller" class="scroller"><ul id="list" role="list" aria-label="Parts"></ul></div>
`;

const $ = <T extends HTMLElement>(sel: string) => app.querySelector<T>(sel)!;
const search = $<HTMLInputElement>("#search");
const groupSelect = $<HTMLSelectElement>("#group");
const onlyChangedBox = $<HTMLInputElement>("#only-changed");
const percentInput = $<HTMLInputElement>("#percent");
const changePricesBtn = $<HTMLButtonElement>("#change-prices");
const resetAllBtn = $<HTMLButtonElement>("#reset-all");
const foundEl = $<HTMLParagraphElement>("#found");
const changedEl = $<HTMLParagraphElement>("#changed");
const scroller = $<HTMLDivElement>("#scroller");
const list = $<HTMLUListElement>("#list");

type Row = {
  li: HTMLLIElement;
  input: HTMLInputElement;
  was: HTMLSpanElement;
  reset: HTMLButtonElement;
  /** Position in `visible`, used for the vertical offset. */
  pos: number;
};

/** Rows in the DOM, keyed by part index. */
const rows = new Map<number, Row>();
/** Indexes into `parts` of the parts that are found now, in data order. */
let visible: number[] = [];

function fmt(cents: number): string {
  return (cents / 100).toFixed(2);
}

/** Returns cents, or null if the text is not a number above 0. */
function parsePrice(text: string): number | null {
  const t = text.trim().replace(/^\$/, "");
  if (!/^(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const cents = Math.round(Number(t) * 100);
  return cents >= 1 ? cents : null;
}

/** Sets the new price of a part, or removes its change when `cents` is undefined. */
function setPrice(idx: number, cents: number | undefined) {
  const part = parts[idx];
  const current = ui.getState().changes;
  const old = current[part.id];
  // A price equal to the data is not a change.
  const next = cents === undefined || cents === part.price ? undefined : cents;
  if (old === next) return;
  const changes = { ...current };
  if (next === undefined) delete changes[part.id];
  else changes[part.id] = next;
  ui.changes = changes;
}

function updateRow(row: Row, idx: number, changes: Record<string, number>) {
  const part = parts[idx];
  const cur = changes[part.id];
  const changed = cur !== undefined;
  // Do not overwrite text the owner is typing right now.
  if (document.activeElement !== row.input) row.input.value = fmt(cur ?? part.price);
  row.was.textContent = changed ? `was $${fmt(part.price)}` : "";
  row.reset.hidden = !changed;
  row.li.classList.toggle("changed", changed);
  row.li.style.top = `${row.pos * ROW_H}px`;
}

function createRow(idx: number): Row {
  const part = parts[idx];
  const li = document.createElement("li");
  li.setAttribute("role", "listitem");
  li.className = "row";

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

  const reset = document.createElement("button");
  reset.type = "button";
  reset.textContent = "Reset";

  li.append(name, group, input, was, reset);

  const commit = () => {
    const cents = parsePrice(input.value);
    if (cents !== null) setPrice(idx, cents);
    input.value = fmt(ui.getState().changes[part.id] ?? part.price);
    refreshAll();
  };
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      commit();
    }
  });
  input.addEventListener("blur", commit);
  reset.addEventListener("click", () => {
    setPrice(idx, undefined);
    refreshAll();
  });

  return { li, input, was, reset, pos: 0 };
}

/** Draws the rows that are on screen, and keeps the others out of the DOM. */
function renderRows() {
  const top = scroller.scrollTop;
  const first = Math.max(0, Math.floor(top / ROW_H) - OVERSCAN);
  const last = Math.min(visible.length, Math.ceil((top + scroller.clientHeight) / ROW_H) + OVERSCAN);

  const wanted = new Set<number>();
  for (let pos = first; pos < last; pos++) wanted.add(visible[pos]);

  for (const [idx, row] of rows) {
    // A row with the focus stays, so text being typed is not lost.
    if (!wanted.has(idx) && row.input !== document.activeElement) {
      row.li.remove();
      rows.delete(idx);
    }
  }
  for (let pos = first; pos < last; pos++) {
    const idx = visible[pos];
    let row = rows.get(idx);
    if (!row) {
      row = createRow(idx);
      rows.set(idx, row);
      list.append(row.li);
    }
    row.pos = pos;
  }

  const changes = ui.getState().changes;
  for (const [idx, row] of rows) updateRow(row, idx, changes);
}

/** Updates the counts and the rows on screen. The list does not move. */
function refreshAll() {
  const changes = ui.getState().changes;
  foundEl.textContent = `Found: ${visible.length}`;
  changedEl.textContent = `Changed: ${Object.keys(changes).length}`;
  for (const [idx, row] of rows) updateRow(row, idx, changes);
}

/** Finds the parts that match the filters. Called when a filter changes. */
function applyFilter() {
  const words = ui.query.toLowerCase().split(/\s+/).filter((w) => w.length > 0);
  const group = ui.group;
  const onlyChanged = ui.onlyChanged;
  const changes = ui.getState().changes;

  visible = [];
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (group !== "All" && part.group !== group) continue;
    if (onlyChanged && changes[part.id] === undefined) continue;
    const name = lowerNames[i];
    if (!words.every((w) => name.includes(w))) continue;
    visible.push(i);
  }

  for (const row of rows.values()) row.li.remove();
  rows.clear();
  list.style.height = `${visible.length * ROW_H}px`;
  scroller.scrollTop = 0;
  renderRows();
  refreshAll();
}

search.addEventListener("input", () => {
  ui.query = search.value;
  applyFilter();
});
groupSelect.addEventListener("change", () => {
  ui.group = groupSelect.value;
  applyFilter();
});
onlyChangedBox.addEventListener("change", () => {
  ui.onlyChanged = onlyChangedBox.checked;
  applyFilter();
});

changePricesBtn.addEventListener("click", () => {
  const text = percentInput.value.trim();
  if (text === "") return;
  const percent = Number(text);
  if (!Number.isFinite(percent)) return;

  const changes = { ...ui.getState().changes };
  for (const idx of visible) {
    const part = parts[idx];
    const current = changes[part.id] ?? part.price;
    const next = Math.round((current * (100 + percent)) / 100);
    // A price below one cent is not allowed, so that part stays as it is.
    if (next < 1) continue;
    if (next === part.price) delete changes[part.id];
    else changes[part.id] = next;
  }
  ui.changes = changes;
  refreshAll();
});

resetAllBtn.addEventListener("click", () => {
  ui.changes = {};
  refreshAll();
});

scroller.addEventListener("scroll", renderRows);
window.addEventListener("resize", renderRows);

applyFilter();
