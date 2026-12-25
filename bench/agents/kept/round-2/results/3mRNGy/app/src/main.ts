import { store } from "jods";
import { reconcileList } from "jods/list";
import { parts, type Part } from "../data/parts";

const byId = new Map<string, Part>(parts.map((p) => [p.id, p]));

/** The state. `prices` holds only the changed prices, in cents, by part id. */
const s = store({
  query: "",
  group: "All",
  onlyChanged: false,
  prices: {} as Record<string, number>,
});

function priceOf(id: string): number {
  return s.prices[id] ?? byId.get(id)!.price;
}

/** Sets a price. A price equal to the one from the data is not kept as a change. */
function setPrice(id: string, cents: number) {
  if (priceOf(id) === cents) return;
  const next = { ...s.prices };
  if (cents === byId.get(id)!.price) delete next[id];
  else next[id] = cents;
  s.prices = next;
}

function fmt(cents: number): string {
  return (cents / 100).toFixed(2);
}

/** The parts that are found now, with the search, the group and "Only changed". */
function found(): Part[] {
  const words = s.query.toLowerCase().split(/\s+/).filter((w) => w !== "");
  const group = s.group;
  const onlyChanged = s.onlyChanged;
  const prices = s.prices;
  return parts.filter(
    (p) =>
      (group === "All" || p.group === group) &&
      (!onlyChanged || prices[p.id] !== undefined) &&
      words.every((w) => p.name.toLowerCase().includes(w)),
  );
}

// The page. The names of the elements are the ones in TASK.md.
const app = document.querySelector<HTMLDivElement>("#app")!;
app.innerHTML = `
  <h1>Prices of a hardware store</h1>
  <div class="controls">
    <label for="search">Search</label>
    <input id="search" type="search" autocomplete="off" />
    <label for="group">Group</label>
    <select id="group">
      <option>All</option>
      <option>Screws</option>
      <option>Nuts</option>
      <option>Hooks</option>
      <option>Hinges</option>
    </select>
    <label><input id="only-changed" type="checkbox" /> Only changed</label>
  </div>
  <div class="controls">
    <label for="percent">Percent</label>
    <input id="percent" type="number" step="any" />
    <button id="change-prices" type="button">Change prices</button>
    <button id="reset-all" type="button">Reset all</button>
  </div>
  <p id="found"></p>
  <p id="changed"></p>
  <ul id="parts" role="list" aria-label="Parts"></ul>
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

/** Reads the typed price. Not a number above 0: the field shows the price from before. */
function commitPrice(id: string, input: HTMLInputElement) {
  const text = input.value.trim().replace(",", ".");
  if (/^(\d+\.?\d*|\.\d+)$/.test(text)) {
    const cents = Math.round(Number(text) * 100);
    if (cents >= 1) setPrice(id, cents);
  }
  input.value = fmt(priceOf(id));
}

function setText(el: Element, text: string) {
  if (el.textContent !== text) el.textContent = text;
}

/** The parts of one row, found once when the row is made. */
type Row = {
  name: Element;
  group: Element;
  input: HTMLInputElement;
  was: Element;
  reset: HTMLButtonElement;
};
const rows = new WeakMap<HTMLLIElement, Row>();

function createRow(id: string): HTMLLIElement {
  const li = document.createElement("li");
  li.innerHTML = `
    <span class="name"></span>
    <span class="group"></span>
    <input class="price" type="text" inputmode="decimal" aria-label="Price" />
    <span class="was"></span>
    <button class="reset" type="button">Reset</button>
  `;
  const input = li.querySelector<HTMLInputElement>(".price")!;
  const reset = li.querySelector<HTMLButtonElement>(".reset")!;
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      commitPrice(id, input);
    }
  });
  input.addEventListener("blur", () => commitPrice(id, input));
  reset.addEventListener("click", () => {
    setPrice(id, byId.get(id)!.price);
  });
  rows.set(li, {
    name: li.querySelector(".name")!,
    group: li.querySelector(".group")!,
    input,
    was: li.querySelector(".was")!,
    reset,
  });
  return li;
}

function updateRow(li: HTMLLIElement, p: Part) {
  const row = rows.get(li)!;
  const price = priceOf(p.id);
  const changed = price !== p.price;
  setText(row.name, p.name);
  setText(row.group, p.group);
  // Do not overwrite what the owner is typing.
  if (document.activeElement !== row.input && row.input.value !== fmt(price)) {
    row.input.value = fmt(price);
  }
  setText(row.was, changed ? `was $${fmt(p.price)}` : "");
  row.reset.hidden = !changed;
}

/** Runs now, and again when the state it reads changes. Keeps the DOM rows, so the scroll stays. */
function render() {
  const shown = found();
  reconcileList<Part, HTMLLIElement>(listEl, shown, (p) => p.id, (p, _i, node) => {
    const li = node ?? createRow(p.id);
    updateRow(li, p);
    return li;
  });
  setText(foundEl, `Found: ${shown.length}`);
  setText(changedEl, `Changed: ${Object.keys(s.prices).length}`);
}

s.subscribe(render);

searchEl.addEventListener("input", () => {
  s.query = searchEl.value;
  listEl.scrollTop = 0;
});
groupEl.addEventListener("change", () => {
  s.group = groupEl.value;
  listEl.scrollTop = 0;
});
onlyChangedEl.addEventListener("change", () => {
  s.onlyChanged = onlyChangedEl.checked;
  listEl.scrollTop = 0;
});

/**
 * The new price in cents: the price now, changed by `pct` percent, rounded to the cent.
 * Computed in whole units so that the rounding is exact.
 */
function changeBy(cents: number, pct: number): number {
  const factor = Math.round((100 + pct) * 1e6);
  return Math.max(1, Math.round((cents * factor) / 1e8));
}

changePricesEl.addEventListener("click", () => {
  const raw = percentEl.value.trim();
  const pct = Number(raw);
  // An empty field, or a percent that would make prices 0 or below, changes nothing.
  if (raw === "" || !Number.isFinite(pct) || pct <= -100 || pct > 1000) return;
  const next = { ...s.prices };
  for (const p of found()) {
    const newCents = changeBy(priceOf(p.id), pct);
    if (newCents === p.price) delete next[p.id];
    else next[p.id] = newCents;
  }
  s.prices = next;
});

resetAllEl.addEventListener("click", () => {
  s.prices = {};
});
