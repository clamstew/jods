import { json, store } from "jods";
import { parts } from "../data/parts";

/** Changed prices: part id -> new price in cents. Only parts whose price differs from the data. */
type Overrides = Record<string, number>;

const state = store({
  search: "",
  group: "All",
  onlyChanged: false,
  overrides: {} as Overrides,
});

const ROW_HEIGHT = 48; // px, must match `.row` in style.css
const OVERSCAN = 6; // extra rows drawn above and below the view

type Row = {
  li: HTMLLIElement;
  input: HTMLInputElement;
  was: HTMLSpanElement;
  reset: HTMLButtonElement;
};

// ---- Page -------------------------------------------------------------

const app = document.querySelector<HTMLDivElement>("#app")!;
app.innerHTML = `
  <h1>Prices of a hardware store</h1>
  <div class="toolbar">
    <label for="search">Search</label>
    <input id="search" type="search" autocomplete="off" />
    <label for="group">Group</label>
    <select id="group">
      <option value="All">All</option>
      <option value="Screws">Screws</option>
      <option value="Nuts">Nuts</option>
      <option value="Hooks">Hooks</option>
      <option value="Hinges">Hinges</option>
    </select>
    <input id="onlyChanged" type="checkbox" />
    <label for="onlyChanged">Only changed</label>
  </div>
  <div class="toolbar">
    <label for="percent">Percent</label>
    <input id="percent" type="number" step="any" />
    <button id="changePrices" type="button">Change prices</button>
    <button id="resetAll" type="button">Reset all</button>
  </div>
  <p class="counts"><span id="found"></span> <span id="changed"></span></p>
  <div id="scroll">
    <ul id="parts" role="list" aria-label="Parts"></ul>
  </div>
`;

const searchInput = document.querySelector<HTMLInputElement>("#search")!;
const groupSelect = document.querySelector<HTMLSelectElement>("#group")!;
const onlyChangedInput = document.querySelector<HTMLInputElement>("#onlyChanged")!;
const percentInput = document.querySelector<HTMLInputElement>("#percent")!;
const changePricesButton = document.querySelector<HTMLButtonElement>("#changePrices")!;
const resetAllButton = document.querySelector<HTMLButtonElement>("#resetAll")!;
const foundText = document.querySelector<HTMLSpanElement>("#found")!;
const changedText = document.querySelector<HTMLSpanElement>("#changed")!;
const scroll = document.querySelector<HTMLDivElement>("#scroll")!;
const list = document.querySelector<HTMLUListElement>("#parts")!;

// ---- Helpers ----------------------------------------------------------

function formatDollars(cents: number): string {
  return (cents / 100).toFixed(2);
}

/** "3.20", "3", "$3.5" -> cents. Null if it is not a number above 0. */
function parseDollars(text: string): number | null {
  const match = /^\s*\$?\s*(\d+(\.\d*)?|\.\d+)\s*$/.exec(text);
  if (!match) return null;
  const cents = Math.round(Number(match[1]) * 100);
  return Number.isSafeInteger(cents) && cents > 0 ? cents : null;
}

/** "10" -> 10, "-2.5" -> -2.5. Null if empty or not a number. */
function parsePercent(text: string): number | null {
  if (text.trim() === "") return null;
  const n = Number(text);
  return Number.isFinite(n) ? n : null;
}

function priceOf(overrides: Overrides, index: number): number {
  return overrides[parts[index].id] ?? parts[index].price;
}

/** Sets or removes the change of one part in a copy of the overrides. */
function setPrice(overrides: Overrides, index: number, cents: number): void {
  const part = parts[index];
  if (cents === part.price) {
    delete overrides[part.id];
  } else {
    overrides[part.id] = cents;
  }
}

// ---- Current view (filled by recompute) ---------------------------------

let overrides: Overrides = {};
/** Indexes into `parts` of the parts that are found now, in data order. */
let found: number[] = [];

function recompute(): void {
  const s = json(state);
  overrides = s.overrides;
  const words = s.search.toLowerCase().split(/\s+/).filter(w => w !== "");
  found = [];
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (s.group !== "All" && part.group !== s.group) continue;
    if (s.onlyChanged && overrides[part.id] === undefined) continue;
    const name = part.name.toLowerCase();
    if (!words.every(word => name.includes(word))) continue;
    found.push(i);
  }
}

// ---- Drawing ----------------------------------------------------------

const rows = new Map<number, Row>(); // part index -> its row element, only for visible parts

function createRow(index: number): Row {
  const part = parts[index];
  const li = document.createElement("li");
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

  // Commit on Enter and when the owner leaves the field. The element is kept, so a click
  // on another button in the same moment still reaches it.
  input.addEventListener("keydown", event => {
    if (event.key === "Enter") commitPrice(index, input);
  });
  input.addEventListener("blur", () => commitPrice(index, input));
  reset.addEventListener("click", () => resetOne(index));

  li.append(name, group, input, was, reset);
  return { li, input, was, reset };
}

function updateRow(index: number, row: Row, top: number): void {
  row.li.style.top = `${top}px`;
  const price = priceOf(overrides, index);
  const changed = price !== parts[index].price;
  // Do not overwrite what the owner is typing.
  if (document.activeElement !== row.input) {
    row.input.value = formatDollars(price);
  }
  row.was.textContent = changed ? `was $${formatDollars(parts[index].price)}` : "";
  row.was.hidden = !changed;
  row.reset.hidden = !changed;
}

function draw(): void {
  list.style.height = `${found.length * ROW_HEIGHT}px`;

  const viewHeight = scroll.clientHeight || 600;
  const first = Math.max(0, Math.floor(scroll.scrollTop / ROW_HEIGHT) - OVERSCAN);
  const last = Math.min(found.length, Math.ceil((scroll.scrollTop + viewHeight) / ROW_HEIGHT) + OVERSCAN);

  const visible = new Map<number, number>(); // part index -> position in the found list
  for (let pos = first; pos < last; pos++) visible.set(found[pos], pos);

  // Remove rows that scrolled out. Keep a row with focus, so typing is not lost.
  for (const [index, row] of rows) {
    if (!visible.has(index) && !row.li.contains(document.activeElement)) {
      row.li.remove();
      rows.delete(index);
    }
  }

  for (const [index, pos] of visible) {
    let row = rows.get(index);
    if (!row) {
      row = createRow(index);
      rows.set(index, row);
      list.append(row.li);
    }
    updateRow(index, row, pos * ROW_HEIGHT);
  }
}

function updateCounts(): void {
  foundText.textContent = `Found: ${found.length}`;
  changedText.textContent = `Changed: ${Object.keys(overrides).length}`;
}

// The subscriber runs now and after every change of the state it read.
state.subscribe(() => {
  recompute();
  updateCounts();
  draw();
});

// ---- Actions ----------------------------------------------------------

function commitPrice(index: number, input: HTMLInputElement): void {
  const cents = parseDollars(input.value);
  if (cents !== null && cents !== priceOf(overrides, index)) {
    const next = { ...json(state).overrides };
    setPrice(next, index, cents);
    state.overrides = next; // redraws; the focused input keeps its text
  }
  // A price that is not valid, or the same as before, shows the price again.
  input.value = formatDollars(priceOf(overrides, index));
}

function resetOne(index: number): void {
  const next = { ...json(state).overrides };
  delete next[parts[index].id];
  state.overrides = next;
}

function changeAll(percent: number): void {
  const next = { ...json(state).overrides };
  for (const index of found) {
    const cents = Math.round((priceOf(next, index) * (100 + percent)) / 100);
    setPrice(next, index, Math.max(1, cents)); // a price is never below 1 cent
  }
  state.overrides = next;
}

// ---- Events -----------------------------------------------------------

searchInput.addEventListener("input", () => {
  scroll.scrollTop = 0;
  state.search = searchInput.value;
});

groupSelect.addEventListener("change", () => {
  scroll.scrollTop = 0;
  state.group = groupSelect.value;
});

onlyChangedInput.addEventListener("change", () => {
  scroll.scrollTop = 0;
  state.onlyChanged = onlyChangedInput.checked;
});

changePricesButton.addEventListener("click", () => {
  const percent = parsePercent(percentInput.value);
  if (percent === null) return;
  changeAll(percent);
});

resetAllButton.addEventListener("click", () => {
  state.overrides = {};
});

scroll.addEventListener("scroll", () => draw());
