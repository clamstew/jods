import { store } from "jods";
import { parts } from "../data/parts";

// ---------- Page skeleton ----------

const app = document.querySelector<HTMLDivElement>("#app")!;
app.innerHTML = `
  <h1>Prices of a hardware store</h1>
  <div class="filters">
    <label for="search">Search</label>
    <input id="search" type="text" autocomplete="off" />
    <label for="group">Group</label>
    <select id="group">
      <option value="All">All</option>
      <option value="Screws">Screws</option>
      <option value="Nuts">Nuts</option>
      <option value="Hooks">Hooks</option>
      <option value="Hinges">Hinges</option>
    </select>
    <input id="only-changed" type="checkbox" />
    <label for="only-changed">Only changed</label>
  </div>
  <div class="bulk">
    <label for="percent">Percent</label>
    <input id="percent" type="text" inputmode="decimal" autocomplete="off" />
    <button id="change-prices" type="button">Change prices</button>
    <button id="reset-all" type="button">Reset all</button>
  </div>
  <p class="status">
    <span id="found"></span> <span id="changed"></span>
  </p>
  <ul id="parts" role="list" aria-label="Parts"></ul>
`;

function must<T extends Element>(selector: string): T {
  const el = app.querySelector<T>(selector);
  if (!el) throw new Error(`Missing element ${selector}`);
  return el;
}

const searchInput = must<HTMLInputElement>("#search");
const groupSelect = must<HTMLSelectElement>("#group");
const onlyChangedBox = must<HTMLInputElement>("#only-changed");
const percentInput = must<HTMLInputElement>("#percent");
const changePricesButton = must<HTMLButtonElement>("#change-prices");
const resetAllButton = must<HTMLButtonElement>("#reset-all");
const foundText = must<HTMLSpanElement>("#found");
const changedText = must<HTMLSpanElement>("#changed");
const list = must<HTMLUListElement>("#parts");

// ---------- State ----------

// Filter settings live in a jods store. Changing one of them runs `showFilter`.
const filter = store({
  search: "",
  group: "All",
  onlyChanged: false,
});

// Changed prices, in cents, only for parts whose price is not the one from the data.
// A part is in this map exactly when it is changed.
const prices = new Map<string, number>();

// Lower-case names, computed once, so each search does not lower-case 4,800 names.
const lowerNames = parts.map((p) => p.name.toLowerCase());

function priceOf(index: number): number {
  return prices.get(parts[index].id) ?? parts[index].price;
}

// ---------- Parsing and formatting ----------

/** "3.20", "3", "$3.2" -> cents. Null if it is not a number above 0. */
function parsePrice(text: string): number | null {
  const m = /^\$?\s*(\d+\.?\d*|\.\d+)$/.exec(text.trim());
  if (!m) return null;
  const cents = Math.round(Number(m[1]) * 100);
  return cents >= 1 ? cents : null;
}

/** "10", "-2.5", "+3" -> number. Null if it is empty or not a number. */
function parsePercent(text: string): number | null {
  const t = text.trim();
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

function formatCents(cents: number): string {
  return (cents / 100).toFixed(2);
}

// ---------- Finding parts ----------

/** Indexes of the parts that are found now, in the order of the data. */
function foundIndexes(): number[] {
  const words = filter.search.toLowerCase().split(/\s+/).filter((w) => w !== "");
  const group = filter.group;
  const onlyChanged = filter.onlyChanged;
  const result: number[] = [];
  for (let i = 0; i < parts.length; i++) {
    if (group !== "All" && parts[i].group !== group) continue;
    if (onlyChanged && !prices.has(parts[i].id)) continue;
    const name = lowerNames[i];
    let ok = true;
    for (const w of words) {
      if (!name.includes(w)) {
        ok = false;
        break;
      }
    }
    if (ok) result.push(i);
  }
  return result;
}

// ---------- Rows ----------

type Row = {
  item: HTMLLIElement;
  input: HTMLInputElement;
  extra: HTMLSpanElement;
  resetButton: HTMLButtonElement;
  wasText: HTMLSpanElement;
};

const rows: Row[] = parts.map((part, index) => {
  const item = document.createElement("li");

  const name = document.createElement("span");
  name.className = "name";
  name.textContent = part.name;

  const group = document.createElement("span");
  group.className = "group";
  group.textContent = part.group;

  const input = document.createElement("input");
  input.type = "text";
  input.inputMode = "decimal";
  input.autocomplete = "off";
  input.setAttribute("aria-label", "Price");

  const extra = document.createElement("span");
  extra.className = "extra";

  const wasText = document.createElement("span");
  wasText.textContent = `was $${formatCents(part.price)}`;

  const resetButton = document.createElement("button");
  resetButton.type = "button";
  resetButton.textContent = "Reset";

  item.append(name, group, input, extra);

  const row: Row = { item, input, extra, resetButton, wasText };

  // A new price counts on Enter or when leaving the field.
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      commitPrice(index);
    }
  });
  input.addEventListener("blur", () => commitPrice(index));
  resetButton.addEventListener("click", () => {
    setPrice(index, parts[index].price);
    afterPriceChange([index]);
  });

  refreshRow(index, row);
  return row;
});

/** Brings the text field, the "was" text and the Reset button in line with the price. */
function refreshRow(index: number, row: Row = rows[index]): void {
  const changed = prices.has(parts[index].id);
  row.input.value = formatCents(priceOf(index));
  if (changed) {
    row.extra.replaceChildren(row.wasText, " ", row.resetButton);
  } else {
    row.extra.replaceChildren();
  }
}

function setPrice(index: number, cents: number): void {
  const id = parts[index].id;
  if (cents === parts[index].price) {
    prices.delete(id);
  } else {
    prices.set(id, cents);
  }
}

function commitPrice(index: number): void {
  const cents = parsePrice(rows[index].input.value);
  if (cents !== null) {
    setPrice(index, cents);
  }
  // Show the price in the cents format, or the old price again if the text was not a price.
  afterPriceChange([index]);
}

/** Updates the rows that changed, the status and, if needed, the list. Keeps the scroll position. */
function afterPriceChange(indexes: number[]): void {
  for (const i of indexes) refreshRow(i);
  renderList();
}

// ---------- List ----------

/** Puts the rows of the found parts into the list, moving only what is out of place. */
function renderList(): void {
  const found = foundIndexes();
  const scrollTop = list.scrollTop;

  // Walk the list and the wanted rows together. Rows already in place are not touched,
  // so a focused field keeps its focus.
  let ref: ChildNode | null = list.firstChild;
  for (const i of found) {
    const item = rows[i].item;
    if (item === ref) {
      ref = ref.nextSibling;
    } else {
      list.insertBefore(item, ref);
    }
  }
  while (ref) {
    const next: ChildNode | null = ref.nextSibling;
    list.removeChild(ref);
    ref = next;
  }

  list.scrollTop = scrollTop;
  renderStatus(found.length);
}

function renderStatus(foundCount: number = foundIndexes().length): void {
  foundText.textContent = `Found: ${foundCount}`;
  changedText.textContent = `Changed: ${prices.size}`;
}

// A filter changed: the list starts at the top again.
filter.subscribe(
  () => {
    renderList();
    list.scrollTop = 0;
  },
  { skipInitialCall: true },
);

// ---------- Controls ----------

searchInput.addEventListener("input", () => {
  filter.search = searchInput.value;
});

groupSelect.addEventListener("change", () => {
  filter.group = groupSelect.value;
});

onlyChangedBox.addEventListener("change", () => {
  filter.onlyChanged = onlyChangedBox.checked;
});

changePricesButton.addEventListener("click", () => {
  const percent = parsePercent(percentInput.value);
  if (percent === null) return;

  const found = foundIndexes();
  const touched: number[] = [];
  for (const i of found) {
    const current = priceOf(i);
    // Rounded to the cent, half up. A price never goes below one cent.
    const next = Math.max(1, Math.round((current * (100 + percent)) / 100 + 1e-9));
    if (next !== current) {
      setPrice(i, next);
      touched.push(i);
    }
  }
  // Parts that became unchanged, or stayed changed, are refreshed as well.
  afterPriceChange(touched);
});

resetAllButton.addEventListener("click", () => {
  const changedIndexes: number[] = [];
  for (let i = 0; i < parts.length; i++) {
    if (prices.has(parts[i].id)) changedIndexes.push(i);
  }
  prices.clear();
  afterPriceChange(changedIndexes);
});

// ---------- Start ----------

renderList();
