import { store } from "jods";
import { batch } from "jods/batch";
import { parts, type Part } from "../data/parts";

/** Every row has this height in pixels; the list is a window onto them. */
const ROW_HEIGHT = 44;
/** Rows drawn above and below the visible area. */
const OVERSCAN = 10;

/** Everything the page shows that depends on the owner's choices. */
const state = store({
  query: "",
  group: "All",
  onlyChanged: false,
  /** Part id -> price in cents, for parts whose price was ever typed or changed. */
  overrides: {} as Record<string, number>,
  /** Goes up with every price change, so the page always redraws after one. */
  version: 0,
});

const lowerNames = parts.map((p) => p.name.toLowerCase());

function priceOf(part: Part): number {
  const changed: number | undefined = state.overrides[part.id];
  return changed === undefined ? part.price : changed;
}

/** Sets one price in cents. Its own write, so it notifies the page. */
function setPrice(id: string, cents: number): void {
  batch(state, () => {
    state.overrides[id] = cents;
    state.version++;
  });
}

function formatCents(cents: number): string {
  return (cents / 100).toFixed(2);
}

/** "3.20", "3", "$3.5" -> cents. Null when it is not a number above 0. */
function parseDollars(text: string): number | null {
  const match = /^\$?(\d+(\.\d*)?|\.\d+)$/.exec(text.trim());
  if (!match) return null;
  const cents = Math.round(Number(match[1]) * 100 + 1e-7);
  return cents >= 1 ? cents : null;
}

// ---- Page structure -------------------------------------------------------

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
    <input id="only-changed" type="checkbox" />
    <label for="only-changed">Only changed</label>
  </div>
  <div class="controls">
    <label for="percent">Percent</label>
    <input id="percent" type="number" step="any" />
    <button id="apply" type="button">Change prices</button>
    <button id="reset-all" type="button">Reset all</button>
  </div>
  <p id="found"></p>
  <p id="changed"></p>
  <div id="parts" role="list" aria-label="Parts" tabindex="0">
    <div id="inner"></div>
  </div>
`;

const searchInput = document.querySelector<HTMLInputElement>("#search")!;
const groupSelect = document.querySelector<HTMLSelectElement>("#group")!;
const onlyChangedBox = document.querySelector<HTMLInputElement>("#only-changed")!;
const percentInput = document.querySelector<HTMLInputElement>("#percent")!;
const applyButton = document.querySelector<HTMLButtonElement>("#apply")!;
const resetAllButton = document.querySelector<HTMLButtonElement>("#reset-all")!;
const foundText = document.querySelector<HTMLParagraphElement>("#found")!;
const changedText = document.querySelector<HTMLParagraphElement>("#changed")!;
const list = document.querySelector<HTMLDivElement>("#parts")!;
const inner = document.querySelector<HTMLDivElement>("#inner")!;

// ---- Rows -----------------------------------------------------------------

type RowView = {
  part: Part;
  el: HTMLDivElement;
  price: HTMLInputElement;
  was: HTMLSpanElement | null;
  reset: HTMLButtonElement | null;
};

/** Rows on screen (or holding focus), by part id. */
const rows = new Map<string, RowView>();
/** The parts found by the current search, in data order. */
let found: Part[] = [];
/** Position of each found part in `found`. */
let positionOf = new Map<string, number>();
/** Search, group and checkbox as they were at the last render. */
let shownKey: string | null = null;

function commitPrice(part: Part, input: HTMLInputElement): void {
  const cents = parseDollars(input.value);
  if (cents !== null && cents !== priceOf(part)) {
    setPrice(part.id, cents);
  }
  // Valid or not, show the price that is in effect now.
  input.value = formatCents(priceOf(part));
}

function createRow(part: Part): RowView {
  const el = document.createElement("div");
  el.setAttribute("role", "listitem");
  el.dataset.id = part.id;
  el.className = "row";

  const name = document.createElement("span");
  name.className = "name";
  name.textContent = part.name;

  const group = document.createElement("span");
  group.className = "group";
  group.textContent = part.group;

  const price = document.createElement("input");
  price.type = "text";
  price.inputMode = "decimal";
  price.className = "price";
  price.setAttribute("aria-label", "Price");

  price.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      commitPrice(part, price);
    }
  });
  price.addEventListener("blur", () => commitPrice(part, price));

  el.append(name, group, price);
  return { part, el, price, was: null, reset: null };
}

function updateRow(view: RowView): void {
  const { part, price } = view;
  const cents = priceOf(part);
  const changed = cents !== part.price;

  // Never overwrite what the owner is typing right now.
  if (document.activeElement !== price) {
    price.value = formatCents(cents);
  }

  if (changed) {
    if (!view.was || !view.reset) {
      const was = document.createElement("span");
      was.className = "was";
      const reset = document.createElement("button");
      reset.type = "button";
      reset.textContent = "Reset";
      reset.addEventListener("click", () => {
        setPrice(part.id, part.price);
      });
      view.el.append(was, reset);
      view.was = was;
      view.reset = reset;
    }
    view.was.textContent = `was $${formatCents(part.price)}`;
  } else if (view.was || view.reset) {
    view.was?.remove();
    view.reset?.remove();
    view.was = null;
    view.reset = null;
  }
}

/** Draws only the rows that are in the visible part of the list. */
function renderRows(): void {
  const viewport = list.clientHeight || 400;
  const top = list.scrollTop;
  const first = Math.floor(top / ROW_HEIGHT) - OVERSCAN;
  const last = Math.ceil((top + viewport) / ROW_HEIGHT) + OVERSCAN;

  const visible = new Set<string>();
  for (let i = Math.max(0, first); i < Math.min(found.length, last); i++) {
    visible.add(found[i].id);
  }

  // Keep the row with keyboard focus, so typed text is not lost on scroll.
  const active = document.activeElement;
  if (active instanceof HTMLElement && inner.contains(active)) {
    const focusedId = active.closest<HTMLElement>("[data-id]")?.dataset.id;
    if (focusedId !== undefined && positionOf.has(focusedId)) {
      visible.add(focusedId);
    }
  }

  for (const [id, view] of rows) {
    if (!visible.has(id)) {
      view.el.remove();
      rows.delete(id);
    }
  }

  for (const id of visible) {
    const index = positionOf.get(id)!;
    let view = rows.get(id);
    if (!view) {
      view = createRow(found[index]);
      rows.set(id, view);
      inner.append(view.el);
    }
    view.el.style.top = `${index * ROW_HEIGHT}px`;
    updateRow(view);
  }
}

// ---- Whole page -----------------------------------------------------------

function render(): void {
  void state.version; // read it, so the page redraws when it changes
  const words = state.query.trim().toLowerCase().split(/\s+/).filter((w) => w !== "");
  const group = state.group;
  const onlyChanged = state.onlyChanged;

  const next: Part[] = [];
  let changed = 0;
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    const isChanged = priceOf(part) !== part.price;
    if (isChanged) changed++;
    if (group !== "All" && part.group !== group) continue;
    if (onlyChanged && !isChanged) continue;
    let all = true;
    for (const word of words) {
      if (!lowerNames[i].includes(word)) {
        all = false;
        break;
      }
    }
    if (all) next.push(part);
  }

  const key = JSON.stringify([words, group, onlyChanged]);
  if (key !== shownKey) {
    shownKey = key;
    list.scrollTop = 0;
    for (const view of rows.values()) view.el.remove();
    rows.clear();
  }

  found = next;
  positionOf = new Map(next.map((part, i) => [part.id, i]));
  inner.style.height = `${found.length * ROW_HEIGHT}px`;
  foundText.textContent = `Found: ${found.length}`;
  changedText.textContent = `Changed: ${changed}`;
  renderRows();
}

// ---- Events ---------------------------------------------------------------

searchInput.addEventListener("input", () => {
  state.query = searchInput.value;
});
groupSelect.addEventListener("change", () => {
  state.group = groupSelect.value;
});
onlyChangedBox.addEventListener("change", () => {
  state.onlyChanged = onlyChangedBox.checked;
});
list.addEventListener("scroll", () => renderRows());

applyButton.addEventListener("click", () => {
  const text = percentInput.value.trim();
  if (text === "") return;
  const percent = Number(text);
  // A change of -100% or less would make prices zero or below.
  if (!Number.isFinite(percent) || percent <= -100) return;

  const scale = 1_000_000;
  const factor = scale + Math.round(percent * 10_000);
  batch(state, () => {
    for (const part of found) {
      const next = Math.max(1, Math.round((priceOf(part) * factor) / scale));
      state.overrides[part.id] = next;
    }
    state.version++;
  });
});

resetAllButton.addEventListener("click", () => {
  batch(state, () => {
    state.overrides = {};
    state.version++;
  });
});

state.subscribe(render);
