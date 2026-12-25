import { store } from "jods";
import { parts, type Part } from "../data/parts";

/** Largest price allowed, in cents. Keeps all arithmetic exact. */
const MAX_CENTS = 1e12;

type Row = {
  part: Part;
  haystack: string;
  /** The price from the data, in cents. Never changes. */
  original: number;
  /** The current price, in cents. */
  price: number;
  li: HTMLLIElement;
  input: HTMLInputElement;
  was: HTMLSpanElement;
  reset: HTMLButtonElement;
};

const GROUPS = ["All", "Screws", "Nuts", "Hooks", "Hinges"];

// ---------- Build the page ----------

const app = document.querySelector<HTMLDivElement>("#app")!;
app.innerHTML = `
  <h1>Prices of a hardware store</h1>
  <div class="toolbar">
    <label for="search">Search</label>
    <input id="search" type="search" autocomplete="off" />
    <label for="group">Group</label>
    <select id="group">
      ${GROUPS.map((g) => `<option>${g}</option>`).join("")}
    </select>
    <input id="only-changed" type="checkbox" />
    <label for="only-changed">Only changed</label>
  </div>
  <div class="toolbar">
    <label for="percent">Percent</label>
    <input id="percent" type="text" inputmode="decimal" autocomplete="off" />
    <button id="change-prices" type="button">Change prices</button>
    <button id="reset-all" type="button">Reset all</button>
  </div>
  <div class="status">
    <p id="found"></p>
    <p id="changed"></p>
  </div>
  <ul id="parts" role="list" aria-label="Parts" class="parts"></ul>
`;

const searchEl = document.querySelector<HTMLInputElement>("#search")!;
const groupEl = document.querySelector<HTMLSelectElement>("#group")!;
const onlyChangedEl = document.querySelector<HTMLInputElement>("#only-changed")!;
const percentEl = document.querySelector<HTMLInputElement>("#percent")!;
const changePricesEl = document.querySelector<HTMLButtonElement>("#change-prices")!;
const resetAllEl = document.querySelector<HTMLButtonElement>("#reset-all")!;
const foundEl = document.querySelector<HTMLParagraphElement>("#found")!;
const changedEl = document.querySelector<HTMLParagraphElement>("#changed")!;
const listEl = document.querySelector<HTMLUListElement>("#parts")!;

// ---------- Price helpers ----------

/** "3.20" -> 320. Returns null when the text is not a price above 0. */
function parseDollars(text: string): number | null {
  const s = text.trim();
  if (!/^(\d+(\.\d*)?|\.\d+)$/.test(s)) return null;
  const cents = Math.round(Number((Number(s) * 100).toFixed(6)));
  return cents >= 1 && cents <= MAX_CENTS ? cents : null;
}

/** 320 -> "3.20" */
function formatDollars(cents: number): string {
  return (cents / 100).toFixed(2);
}

// ---------- Rows ----------

function makeRow(part: Part): Row {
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

  const was = document.createElement("span");
  was.className = "was";

  const reset = document.createElement("button");
  reset.type = "button";
  reset.textContent = "Reset";

  li.append(name, group, input, was, reset);

  const row: Row = {
    part,
    haystack: part.name.toLowerCase(),
    original: part.price,
    price: part.price,
    li,
    input,
    was,
    reset,
  };

  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") commit(row);
  });
  input.addEventListener("blur", () => commit(row));
  reset.addEventListener("click", () => setPrice(row, row.original));

  refresh(row);
  return row;
}

/** Show the row's price, "was" text and Reset button from its data. */
function refresh(row: Row): void {
  const text = formatDollars(row.price);
  if (row.input.value !== text) row.input.value = text;
  const changed = row.price !== row.original;
  row.was.textContent = `was ${formatDollars(row.original)}`;
  row.was.hidden = !changed;
  row.reset.hidden = !changed;
}

/** Read the text field. A valid price is kept; anything else shows the old price again. */
function commit(row: Row): void {
  const cents = parseDollars(row.input.value);
  if (cents === null) {
    refresh(row);
    return;
  }
  setPrice(row, cents);
}

function setPrice(row: Row, cents: number): void {
  row.price = cents;
  refresh(row);
  showCounts();
}

const rows: Row[] = parts.map(makeRow);
for (const row of rows) listEl.appendChild(row.li);

// ---------- Filter (jods store) ----------

const view = store({
  query: "",
  group: "All",
  onlyChanged: false,
});

/** The parts that are found now, in the order of the data. */
let shown: Row[] = [];

function applyFilter(): void {
  const words = view.query.trim().toLowerCase().split(/\s+/).filter((w) => w !== "");
  const group = view.group;
  const onlyChanged = view.onlyChanged;

  shown = rows.filter(
    (row) =>
      (group === "All" || row.part.group === group) &&
      (!onlyChanged || row.price !== row.original) &&
      words.every((w) => row.haystack.includes(w))
  );

  listEl.replaceChildren(...shown.map((row) => row.li));
  listEl.scrollTop = 0;
  foundEl.textContent = `Found: ${shown.length}`;
}

function showCounts(): void {
  let changed = 0;
  for (const row of rows) if (row.price !== row.original) changed++;
  changedEl.textContent = `Changed: ${changed}`;
}

searchEl.addEventListener("input", () => {
  view.query = searchEl.value;
});
groupEl.addEventListener("change", () => {
  view.group = groupEl.value;
});
onlyChangedEl.addEventListener("change", () => {
  view.onlyChanged = onlyChangedEl.checked;
});

// ---------- Change many prices ----------

changePricesEl.addEventListener("click", () => {
  const s = percentEl.value.trim();
  if (!/^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(s)) return;
  const percent = Number(s);
  if (!(percent > -100 && percent < 1e6)) return;

  // Work out all new prices first, so that nothing changes if one is out of range.
  const next = shown.map((row) =>
    Math.max(1, Math.round(Number(((row.price * (100 + percent)) / 100).toFixed(6))))
  );
  if (next.some((c) => !Number.isFinite(c) || c > MAX_CENTS)) return;

  shown.forEach((row, i) => {
    row.price = next[i]!;
    refresh(row);
  });
  showCounts();
});

resetAllEl.addEventListener("click", () => {
  for (const row of rows) {
    row.price = row.original;
    refresh(row);
  }
  showCounts();
});

// ---------- Start ----------

view.subscribe(() => applyFilter());
showCounts();
