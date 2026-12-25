import { onUpdate, store } from "jods";
import { parts, type Part } from "../data/parts";

/** Height of one row in px. Must match `#parts li` in style.css. */
const ROW_HEIGHT = 48;
/** Rows drawn above and below the visible part of the list. */
const OVERSCAN = 10;

/** Everything the owner changes. Prices are in cents. */
const state = store({
  search: "",
  group: "All",
  onlyChanged: false,
  /** Changed prices by part id. Only parts whose price differs from the data are in here. */
  overrides: {} as Record<string, number>,
});

const partById = new Map<string, Part>(parts.map((p): [string, Part] => [p.id, p]));
/** Lower-case names, at the same index as in `parts`. */
const lowerNames = parts.map(p => p.name.toLowerCase());
const groups = [...new Set(parts.map(p => p.group))];

document.querySelector("#app")!.innerHTML = `
  <h1>Prices of a hardware store</h1>
  <div class="toolbar">
    <label for="search">Search</label>
    <input id="search" type="search" autocomplete="off">
    <label for="group">Group</label>
    <select id="group">
      <option value="All">All</option>
      ${groups.map(g => `<option value="${g}">${g}</option>`).join("")}
    </select>
    <input id="only-changed" type="checkbox">
    <label for="only-changed">Only changed</label>
  </div>
  <div class="toolbar">
    <label for="percent">Percent</label>
    <input id="percent" type="number" step="any">
    <button id="change-prices" type="button">Change prices</button>
    <button id="reset-all" type="button">Reset all</button>
  </div>
  <p id="found"></p>
  <p id="changed"></p>
  <div id="viewport" tabindex="0">
    <ul id="parts" role="list" aria-label="Parts"></ul>
  </div>
`;

const searchInput = document.querySelector<HTMLInputElement>("#search")!;
const groupSelect = document.querySelector<HTMLSelectElement>("#group")!;
const onlyChangedBox = document.querySelector<HTMLInputElement>("#only-changed")!;
const percentInput = document.querySelector<HTMLInputElement>("#percent")!;
const changePricesButton = document.querySelector<HTMLButtonElement>("#change-prices")!;
const resetAllButton = document.querySelector<HTMLButtonElement>("#reset-all")!;
const foundText = document.querySelector<HTMLParagraphElement>("#found")!;
const changedText = document.querySelector<HTMLParagraphElement>("#changed")!;
const viewport = document.querySelector<HTMLDivElement>("#viewport")!;
const list = document.querySelector<HTMLUListElement>("#parts")!;

type Row = {
  id: string;
  li: HTMLLIElement;
  input: HTMLInputElement;
  was: HTMLSpanElement;
  reset: HTMLButtonElement;
  /** The text the price field showed the last time it was set by the app. */
  shown: string;
};

/** Rows that are drawn now, by part id. */
const rows = new Map<string, Row>();

function formatPrice(cents: number): string {
  return `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
}

/** "3.20", "3", "3.2", ".5" → cents. Anything else, or not above 0, gives null. */
function parsePrice(text: string): number | null {
  const m = /^(\d*)(?:\.(\d{0,2}))?$/.exec(text);
  if (!m || (m[1] === "" && (m[2] ?? "") === "")) return null;
  const cents = Number(m[1] || "0") * 100 + Number((m[2] ?? "").padEnd(2, "0"));
  return cents >= 1 && cents <= 1e9 ? cents : null;
}

/** The price a part has now. */
function priceOf(part: Part): number {
  const changed: number | undefined = state.overrides[part.id];
  return changed ?? part.price;
}

function setOverride(id: string, cents: number | null) {
  const part = partById.get(id)!;
  const overrides: Record<string, number> = { ...state.overrides };
  if (cents === null || cents === part.price) delete overrides[id];
  else overrides[id] = cents;
  state.overrides = overrides;
}

/** The parts that are found now: search, group and "only changed", in the order of the data. */
function filtered(): Part[] {
  const words = state.search.trim().toLowerCase().split(/\s+/).filter(w => w !== "");
  const group = state.group;
  const onlyChanged = state.onlyChanged;
  const overrides = state.overrides;
  const result: Part[] = [];
  parts.forEach((part, i) => {
    if (group !== "All" && part.group !== group) return;
    if (onlyChanged && overrides[part.id] === undefined) return;
    const name = lowerNames[i];
    if (words.every(w => name.includes(w))) result.push(part);
  });
  return result;
}

/** Called when the price field leaves the owner's hands: on Enter or on leaving the field. */
function commit(row: Row) {
  if (row.input.value === row.shown) return; // not typed in
  const part = partById.get(row.id)!;
  const cents = parsePrice(row.input.value.trim());
  if (cents !== null && cents !== priceOf(part)) setOverride(part.id, cents);
  row.shown = formatPrice(priceOf(part));
  row.input.value = row.shown;
}

function createRow(part: Part): Row {
  const li = document.createElement("li");
  li.setAttribute("role", "listitem");
  li.innerHTML = `<span class="name"></span><span class="group"></span><input class="price" type="text" inputmode="decimal" aria-label="Price" autocomplete="off"><span class="was"></span><button type="button">Reset</button>`;
  li.querySelector(".name")!.textContent = part.name;
  li.querySelector(".group")!.textContent = part.group;
  const row: Row = {
    id: part.id,
    li,
    input: li.querySelector<HTMLInputElement>("input")!,
    was: li.querySelector<HTMLSpanElement>(".was")!,
    reset: li.querySelector<HTMLButtonElement>("button")!,
    shown: "",
  };
  row.input.addEventListener("keydown", e => {
    if (e.key === "Enter") commit(row);
  });
  row.input.addEventListener("blur", () => commit(row));
  row.reset.addEventListener("click", () => setOverride(part.id, null));
  return row;
}

function updateRow(row: Row, part: Part) {
  const price = priceOf(part);
  const shown = formatPrice(price);
  // Keep what the owner typed. Otherwise show the current price.
  if (row.input.value === row.shown) row.input.value = shown;
  row.shown = shown;
  const changed = price !== part.price;
  row.was.textContent = changed ? `was $${formatPrice(part.price)}` : "";
  row.reset.hidden = !changed;
}

let frame = 0;
function scheduleRender() {
  if (frame === 0) {
    frame = requestAnimationFrame(() => {
      frame = 0;
      render();
    });
  }
}

function render() {
  const found = filtered();
  const n = found.length;
  const changedCount = Object.keys(state.overrides).length;
  foundText.textContent = `Found: ${n}`;
  changedText.textContent = `Changed: ${changedCount}`;

  // Only draw the rows that are in view, plus some around them.
  const top = viewport.scrollTop;
  const height = viewport.clientHeight || 480;
  const first = Math.max(0, Math.floor(top / ROW_HEIGHT) - OVERSCAN);
  const last = Math.min(n, Math.ceil((top + height) / ROW_HEIGHT) + OVERSCAN);
  const visible = found.slice(first, last);

  const keep = new Set(visible.map(p => p.id));
  for (const [id, row] of rows) {
    if (keep.has(id)) continue;
    // Leave the field first, so a price typed there is not lost.
    if (row.li.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
    row.li.remove();
    rows.delete(id);
  }

  visible.forEach((part, index) => {
    let row = rows.get(part.id);
    if (!row) {
      row = createRow(part);
      rows.set(part.id, row);
    }
    updateRow(row, part);
    // Move only when the row is not already in place, so a focused field keeps its focus.
    if (list.children[index] !== row.li) list.insertBefore(row.li, list.children[index] ?? null);
  });

  // The space above and below stands in for the rows that are not drawn.
  list.style.paddingTop = `${first * ROW_HEIGHT}px`;
  list.style.paddingBottom = `${(n - last) * ROW_HEIGHT}px`;
}

function changeByPercent() {
  const text = percentInput.value.trim();
  const percent = Number(text);
  if (text === "" || !Number.isFinite(percent) || percent <= -100) return;
  const overrides: Record<string, number> = { ...state.overrides };
  for (const part of filtered()) {
    const current: number = overrides[part.id] ?? part.price;
    const next = Math.max(1, Math.round((current * (100 + percent)) / 100));
    if (next === part.price) delete overrides[part.id];
    else overrides[part.id] = next;
  }
  state.overrides = overrides;
}

// Any change to the state shows on the next frame.
onUpdate(state, (_current) => scheduleRender());

searchInput.addEventListener("input", () => {
  state.search = searchInput.value;
  viewport.scrollTop = 0;
});
groupSelect.addEventListener("change", () => {
  state.group = groupSelect.value;
  viewport.scrollTop = 0;
});
onlyChangedBox.addEventListener("change", () => {
  state.onlyChanged = onlyChangedBox.checked;
  viewport.scrollTop = 0;
});
changePricesButton.addEventListener("click", changeByPercent);
resetAllButton.addEventListener("click", () => {
  state.overrides = {};
});
viewport.addEventListener("scroll", scheduleRender, { passive: true });
window.addEventListener("resize", scheduleRender);

scheduleRender();
