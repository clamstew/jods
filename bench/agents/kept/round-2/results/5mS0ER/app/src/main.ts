import { store } from "jods";
import { parts, type Part } from "../data/parts";

/** Height of one row in pixels. Must match `#parts li` in style.css. */
const ROW_HEIGHT = 48;
/** Rows drawn above and below the visible part of the list. */
const OVERSCAN = 10;

const groups = ["All", "Screws", "Nuts", "Hooks", "Hinges"];

type Row = { part: Part; lower: string };
const rows: Row[] = parts.map((part) => ({ part, lower: part.name.toLowerCase() }));

const state = store({
  search: "",
  group: "All",
  onlyChanged: false,
  /** New price in cents, only for parts whose price differs from the data. */
  prices: {} as Record<string, number | undefined>,
});

// Build the page.
const app = document.querySelector<HTMLDivElement>("#app")!;
app.innerHTML = `
  <h1>Prices of a hardware store</h1>
  <div class="controls">
    <label>Search <input id="search" type="search" autocomplete="off"></label>
    <label>Group <select id="group">${groups.map((g) => `<option>${g}</option>`).join("")}</select></label>
    <label><input id="only-changed" type="checkbox"> Only changed</label>
  </div>
  <div class="controls">
    <label>Percent <input id="percent" type="text" inputmode="decimal" autocomplete="off"></label>
    <button id="apply-percent" type="button">Change prices</button>
    <button id="reset-all" type="button">Reset all</button>
  </div>
  <p class="summary"><span id="found"></span> <span id="changed"></span></p>
  <ul id="parts" role="list" aria-label="Parts"></ul>
`;

const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const searchInput = $<HTMLInputElement>("#search");
const groupSelect = $<HTMLSelectElement>("#group");
const onlyChangedBox = $<HTMLInputElement>("#only-changed");
const percentInput = $<HTMLInputElement>("#percent");
const applyButton = $<HTMLButtonElement>("#apply-percent");
const resetAllButton = $<HTMLButtonElement>("#reset-all");
const foundEl = $<HTMLElement>("#found");
const changedEl = $<HTMLElement>("#changed");
const list = $<HTMLUListElement>("#parts");

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = "", text = ""): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function formatPrice(cents: number): string {
  return (cents / 100).toFixed(2);
}

/** Returns the price in cents, or null if the text is not a number above 0. */
function parsePrice(text: string): number | null {
  const t = text.trim();
  if (!/^(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const cents = Math.round(Number(t) * 100);
  return cents >= 1 ? cents : null;
}

/** Returns the percent, or null if the text is not a number. */
function parsePercent(text: string): number | null {
  const t = text.trim();
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  return Number(t);
}

/** Changes the prices in one write, so the list is drawn once. */
function changePrices(change: (next: Record<string, number | undefined>) => void) {
  const next = { ...state.prices };
  change(next);
  state.prices = next;
}

function filterRows(): Row[] {
  const words = state.search.toLowerCase().split(/\s+/).filter(Boolean);
  const group = state.group;
  const onlyChanged = state.onlyChanged;
  const prices = state.prices;
  return rows.filter(
    (r) =>
      (group === "All" || r.part.group === group) &&
      (!onlyChanged || prices[r.part.id] !== undefined) &&
      words.every((w) => r.lower.includes(w))
  );
}

/** Applies a typed price to a part. Invalid text shows the old price again. */
function commitPrice(part: Part, input: HTMLInputElement) {
  const cents = parsePrice(input.value);
  if (cents !== null) {
    const wanted = cents === part.price ? undefined : cents;
    if (state.prices[part.id] !== wanted) {
      changePrices((next) => {
        if (wanted === undefined) delete next[part.id];
        else next[part.id] = wanted;
      });
    }
  }
  input.value = formatPrice(state.prices[part.id] ?? part.price);
}

type View = {
  part: Part;
  li: HTMLLIElement;
  input: HTMLInputElement;
  was: HTMLSpanElement;
  reset: HTMLButtonElement;
};

/** Rows that are on the screen, by part id. A row keeps its element while it stays in view. */
const views = new Map<string, View>();

function createView(part: Part): View {
  const li = el("li");
  li.setAttribute("role", "listitem");
  const input = el("input", "price");
  input.type = "text";
  input.inputMode = "decimal";
  input.setAttribute("aria-label", "Price");
  const was = el("span", "was", `was $${formatPrice(part.price)}`);
  const reset = el("button", "", "Reset");
  reset.type = "button";
  li.append(el("span", "name", part.name), el("span", "group", part.group), input, was, reset);

  const view: View = { part, li, input, was, reset };
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") commitPrice(part, input);
  });
  input.addEventListener("blur", () => commitPrice(part, input));
  reset.addEventListener("click", () => {
    changePrices((next) => {
      delete next[part.id];
    });
  });
  return view;
}

function updateView(view: View, cents: number) {
  const changed = cents !== view.part.price;
  // Do not overwrite text the owner is typing.
  if (document.activeElement !== view.input) view.input.value = formatPrice(cents);
  view.li.classList.toggle("changed", changed);
  view.was.hidden = !changed;
  view.reset.hidden = !changed;
}

let rendering = false;
let dirty = false;

/** Draws the page. Calls made while drawing (from a commit) are drawn again afterwards. */
function render() {
  if (rendering) {
    dirty = true;
    return;
  }
  rendering = true;
  try {
    do {
      dirty = false;
      draw();
    } while (dirty);
  } finally {
    rendering = false;
  }
}

function draw() {
  const found = filterRows();
  const prices = state.prices;
  const total = found.length;
  foundEl.textContent = `Found: ${total}`;
  changedEl.textContent = `Changed: ${Object.keys(prices).length}`;

  // Only the rows near the visible part are in the page. Padding stands in for the others.
  const top = list.scrollTop;
  const height = list.clientHeight || 1;
  const start = Math.min(Math.max(0, Math.floor(top / ROW_HEIGHT) - OVERSCAN), total);
  const end = Math.min(total, Math.max(start, Math.ceil((top + height) / ROW_HEIGHT) + OVERSCAN));
  list.style.paddingTop = `${start * ROW_HEIGHT}px`;
  list.style.paddingBottom = `${(total - end) * ROW_HEIGHT}px`;

  const wanted = new Set<string>();
  for (let i = start; i < end; i++) wanted.add(found[i].part.id);

  for (const [id, view] of views) {
    if (wanted.has(id)) continue;
    // Keep a price that is being typed before its row leaves the page.
    if (view.li.contains(document.activeElement)) commitPrice(view.part, view.input);
    view.li.remove();
    views.delete(id);
  }

  // Put the rows in the order of the data, moving only rows that are out of place.
  let prev: HTMLLIElement | null = null;
  for (let i = start; i < end; i++) {
    const { part } = found[i];
    let view = views.get(part.id);
    if (!view) {
      view = createView(part);
      views.set(part.id, view);
    }
    updateView(view, prices[part.id] ?? part.price);
    const expected: Element | null = prev ? prev.nextElementSibling : list.firstElementChild;
    if (expected !== view.li) list.insertBefore(view.li, expected);
    prev = view.li;
  }
}

// Filter changes start the list at the top. Price changes do not.
searchInput.addEventListener("input", () => {
  list.scrollTop = 0;
  state.search = searchInput.value;
});
groupSelect.addEventListener("change", () => {
  list.scrollTop = 0;
  state.group = groupSelect.value;
});
onlyChangedBox.addEventListener("change", () => {
  list.scrollTop = 0;
  state.onlyChanged = onlyChangedBox.checked;
});

applyButton.addEventListener("click", () => {
  const percent = parsePercent(percentInput.value);
  if (percent === null) return;
  const found = filterRows();
  changePrices((next) => {
    for (const { part } of found) {
      const current = next[part.id] ?? part.price;
      const cents = Math.round(Number(((current * (100 + percent)) / 100).toFixed(6)));
      if (cents < 1) continue;
      if (cents === part.price) delete next[part.id];
      else next[part.id] = cents;
    }
  });
});

resetAllButton.addEventListener("click", () => {
  state.prices = {};
});

list.addEventListener("scroll", render);
window.addEventListener("resize", render);

state.subscribe(render);
