import { store } from "jods";
import { batch } from "jods/batch";
import { parts } from "../data/parts";

/** Height of one part in the list, in pixels. Must match the CSS. */
const ROW = 44;
/** Extra rows drawn above and below the visible ones. */
const BUFFER = 30;

type Row = {
  name: string;
  /** Lower-case name, for the search. */
  text: string;
  group: string;
  /** Price from the data, in cents. */
  base: number;
  /** Current price, in cents. */
  price: number;
};

const state = store({
  rows: parts.map((p): Row => ({
    name: p.name,
    text: p.name.toLowerCase(),
    group: p.group,
    base: p.price,
    price: p.price,
  })),
  search: "",
  group: "All",
  onlyChanged: false,
});

const groups = [...new Set(parts.map((p) => p.group))];

const app = document.querySelector<HTMLDivElement>("#app")!;
app.innerHTML = `
  <h1>Prices of a hardware store</h1>
  <div class="bar">
    <label for="search">Search</label>
    <input id="search" type="search" autocomplete="off" />
    <label for="group">Group</label>
    <select id="group"></select>
    <input id="onlyChanged" type="checkbox" />
    <label for="onlyChanged">Only changed</label>
  </div>
  <div class="bar">
    <label for="percent">Percent</label>
    <input id="percent" type="text" inputmode="decimal" autocomplete="off" />
    <button id="changePrices" type="button">Change prices</button>
    <button id="resetAll" type="button">Reset all</button>
  </div>
  <p id="found"></p>
  <p id="changed"></p>
  <ul id="list" role="list" aria-label="Parts"></ul>
`;

const searchEl = document.querySelector<HTMLInputElement>("#search")!;
const groupEl = document.querySelector<HTMLSelectElement>("#group")!;
const onlyChangedEl = document.querySelector<HTMLInputElement>("#onlyChanged")!;
const percentEl = document.querySelector<HTMLInputElement>("#percent")!;
const changePricesBtn = document.querySelector<HTMLButtonElement>("#changePrices")!;
const resetAllBtn = document.querySelector<HTMLButtonElement>("#resetAll")!;
const foundEl = document.querySelector<HTMLParagraphElement>("#found")!;
const changedEl = document.querySelector<HTMLParagraphElement>("#changed")!;
const list = document.querySelector<HTMLUListElement>("#list")!;

for (const name of ["All", ...groups]) {
  const option = document.createElement("option");
  option.value = name;
  option.textContent = name;
  groupEl.appendChild(option);
}

/** Cents to dollars text, such as 3.20. */
const fmt = (cents: number): string => (cents / 100).toFixed(2);

/** Text to cents. Returns null if it is not a number above 0. */
function parsePrice(raw: string): number | null {
  const s = raw.trim().replace(/^\$/, "");
  if (!/^(\d+\.?\d*|\.\d+)$/.test(s)) return null;
  const cents = Math.round(Number(s) * 100 + 1e-9);
  return cents >= 1 ? cents : null;
}

/** Rounds to a whole number, halves away from zero. */
function roundHalfAway(x: number): number {
  const r = Math.round(Math.abs(x) + 1e-9);
  return x < 0 ? -r : r;
}

/** Indices (into state.rows) of the parts that are found now. */
function computeMatched(): number[] {
  const words = state.search.toLowerCase().split(/\s+/).filter((w) => w !== "");
  const group = state.group;
  const onlyChanged = state.onlyChanged;
  const rows = state.rows;
  const out: number[] = [];
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (group !== "All" && row.group !== group) continue;
    if (onlyChanged && row.price === row.base) continue;
    if (!words.every((w) => row.text.includes(w))) continue;
    out.push(i);
  }
  return out;
}

let matched: number[] = [];
let lastFilterKey = "";

type View = {
  li: HTMLLIElement;
  name: HTMLSpanElement;
  group: HTMLSpanElement;
  input: HTMLInputElement;
  was: HTMLSpanElement;
  reset: HTMLButtonElement;
};

/** Row elements, keyed by index into state.rows. Reused while they stay in the window. */
const views = new Map<number, View>();

/** Save a price from the field: a valid number counts, anything else shows the old price. */
function commit(i: number, input: HTMLInputElement): void {
  const next = parsePrice(input.value);
  const row = state.rows[i];
  if (next !== null && next !== row.price) row.price = next;
  input.value = fmt(state.rows[i].price);
}

function createView(i: number): View {
  const li = document.createElement("li");
  li.setAttribute("role", "listitem");
  li.innerHTML = `
    <span class="name"></span>
    <span class="group"></span>
    <input class="price" aria-label="Price" inputmode="decimal" autocomplete="off" />
    <span class="was"></span>
    <button class="reset" type="button">Reset</button>
  `;
  const view: View = {
    li,
    name: li.querySelector<HTMLSpanElement>(".name")!,
    group: li.querySelector<HTMLSpanElement>(".group")!,
    input: li.querySelector<HTMLInputElement>(".price")!,
    was: li.querySelector<HTMLSpanElement>(".was")!,
    reset: li.querySelector<HTMLButtonElement>(".reset")!,
  };
  view.input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") commit(i, view.input);
  });
  view.input.addEventListener("blur", () => commit(i, view.input));
  view.reset.addEventListener("click", () => {
    const row = state.rows[i];
    row.price = row.base;
  });
  return view;
}

function updateView(view: View, i: number): void {
  const row = state.rows[i];
  const changed = row.price !== row.base;
  if (view.name.textContent !== row.name) view.name.textContent = row.name;
  if (view.group.textContent !== row.group) view.group.textContent = row.group;
  // Do not overwrite what the owner is typing right now.
  if (document.activeElement !== view.input) view.input.value = fmt(row.price);
  view.was.textContent = changed ? `was $${fmt(row.base)}` : "";
  view.was.hidden = !changed;
  view.reset.hidden = !changed;
}

/** Draws only the rows near the scroll position. Row k is always at k * ROW. */
function paint(): void {
  const n = matched.length;
  // The list is always n rows tall, so the largest scroll position follows from n.
  const maxTop = Math.max(0, n * ROW - list.clientHeight);
  if (list.scrollTop > maxTop) list.scrollTop = maxTop;
  const first = Math.floor(Math.min(list.scrollTop, maxTop) / ROW);
  const visible = Math.ceil(list.clientHeight / ROW) + 1;
  const start = Math.min(Math.max(0, first - BUFFER), n);
  const end = Math.min(n, Math.max(start, first + visible + BUFFER));

  list.style.paddingTop = `${start * ROW}px`;
  list.style.paddingBottom = `${(n - end) * ROW}px`;

  const shown = new Set<number>();
  let node: Element | null = list.firstElementChild;
  for (let p = start; p < end; p++) {
    const i = matched[p];
    shown.add(i);
    let view = views.get(i);
    if (!view) {
      view = createView(i);
      views.set(i, view);
    }
    // Put the rows in order without moving the ones that are already in place.
    if (node !== null && view.li === node) node = node.nextElementSibling;
    else list.insertBefore(view.li, node);
    updateView(view, i);
  }
  for (const [i, view] of views) {
    if (!shown.has(i)) {
      view.li.remove();
      views.delete(i);
    }
  }
}

/** Runs after every change of the store. */
function render(): void {
  matched = computeMatched();

  const filterKey = JSON.stringify([state.search, state.group, state.onlyChanged]);
  if (filterKey !== lastFilterKey) {
    lastFilterKey = filterKey;
    list.scrollTop = 0;
  }

  let changed = 0;
  for (const row of state.rows) if (row.price !== row.base) changed++;

  foundEl.textContent = `Found: ${matched.length}`;
  changedEl.textContent = `Changed: ${changed}`;
  paint();
}

searchEl.addEventListener("input", () => {
  state.search = searchEl.value;
});
groupEl.addEventListener("change", () => {
  state.group = groupEl.value;
});
onlyChangedEl.addEventListener("change", () => {
  state.onlyChanged = onlyChangedEl.checked;
});

changePricesBtn.addEventListener("click", () => {
  const raw = percentEl.value.trim();
  if (raw === "") return;
  const percent = Number(raw);
  if (!Number.isFinite(percent)) return;
  const targets = computeMatched();
  batch(state, () => {
    for (const i of targets) {
      const row = state.rows[i];
      const next = roundHalfAway((row.price * (100 + percent)) / 100);
      row.price = Math.max(1, next);
    }
  });
});

resetAllBtn.addEventListener("click", () => {
  batch(state, () => {
    for (const row of state.rows) row.price = row.base;
  });
});

list.addEventListener("scroll", paint);
window.addEventListener("resize", paint);

state.subscribe(() => render());
