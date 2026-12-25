import { store } from "jods";
import { batch } from "jods/batch";
import { parts, type Part } from "../data/parts";

/** Height of one row in pixels. Must match `.row` in style.css. */
const ROW_HEIGHT = 48;
/** Extra rows rendered above and below the visible area. */
const BUFFER = 10;

/** Changed prices in cents, by part id. Only parts whose price differs from the data are in here. */
type Overrides = Record<string, number | undefined>;

const state = store({
  search: "",
  group: "All",
  onlyChanged: false,
  overrides: {} as Overrides,
});

const byId = new Map<string, Part>(parts.map((p) => [p.id, p]));
const lowerNames = parts.map((p) => p.name.toLowerCase());

function fmt(cents: number): string {
  return (cents / 100).toFixed(2);
}

// ---- Page ------------------------------------------------------------------

document.querySelector<HTMLDivElement>("#app")!.innerHTML = `
  <h1>Prices of a hardware store</h1>
  <div class="controls">
    <label for="search">Search</label>
    <input id="search" type="search" autocomplete="off">
    <label for="group">Group</label>
    <select id="group">
      <option>All</option>
      <option>Screws</option>
      <option>Nuts</option>
      <option>Hooks</option>
      <option>Hinges</option>
    </select>
    <input id="only" type="checkbox">
    <label for="only">Only changed</label>
  </div>
  <div class="controls">
    <label for="percent">Percent</label>
    <input id="percent" type="text" inputmode="decimal" autocomplete="off">
    <button id="apply" type="button">Change prices</button>
    <button id="resetAll" type="button">Reset all</button>
  </div>
  <p id="found"></p>
  <p id="changed"></p>
  <ul id="list" role="list" aria-label="Parts" tabindex="0"></ul>
`;

const $ = <T extends HTMLElement>(selector: string): T => document.querySelector<T>(selector)!;
const search = $<HTMLInputElement>("#search");
const group = $<HTMLSelectElement>("#group");
const only = $<HTMLInputElement>("#only");
const percent = $<HTMLInputElement>("#percent");
const apply = $<HTMLButtonElement>("#apply");
const resetAll = $<HTMLButtonElement>("#resetAll");
const found = $<HTMLParagraphElement>("#found");
const changed = $<HTMLParagraphElement>("#changed");
const list = $<HTMLUListElement>("#list");

// ---- Finding parts ---------------------------------------------------------

/** The parts that are found now, in the order of the data. */
function findParts(): Part[] {
  const words = state.search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const wanted = state.group;
  const onlyChanged = state.onlyChanged;
  const overrides = state.overrides;
  const out: Part[] = [];

  parts.forEach((part, i) => {
    if (wanted !== "All" && part.group !== wanted) return;
    if (onlyChanged && overrides[part.id] === undefined) return;
    const name = lowerNames[i];
    for (const word of words) {
      if (!name.includes(word)) return;
    }
    out.push(part);
  });
  return out;
}

// ---- Drawing the list ------------------------------------------------------

/** The found parts as of the last store change. Scrolling reuses it. */
let shown: Part[] = [];
/** Rows in the page. Only the ones near the visible area are used. */
const rows: HTMLLIElement[] = [];

function makeRow(): HTMLLIElement {
  const li = document.createElement("li");
  li.className = "row";
  li.innerHTML = `
    <span class="name"></span>
    <span class="group"></span>
    <input class="price" aria-label="Price" inputmode="decimal" autocomplete="off">
    <span class="was"></span>
    <button type="button" class="reset">Reset</button>
  `;
  return li;
}

function fillRow(li: HTMLLIElement, part: Part, cur: number | undefined): void {
  const sameRow = li.dataset.id === part.id;
  li.dataset.id = part.id;
  li.querySelector(".name")!.textContent = part.name;
  li.querySelector(".group")!.textContent = part.group;

  const input = li.querySelector<HTMLInputElement>(".price")!;
  // Keep what the owner is typing in the field that has focus.
  if (!(sameRow && input === document.activeElement)) {
    input.value = fmt(cur ?? part.price);
  }

  const hide = cur === undefined;
  const was = li.querySelector<HTMLElement>(".was")!;
  const reset = li.querySelector<HTMLButtonElement>(".reset")!;
  was.textContent = `was $${fmt(part.price)}`;
  was.hidden = hide;
  reset.hidden = hide;
}

function renderRows(all: Part[]): void {
  const total = all.length;
  const overrides = state.overrides;
  const count = Math.ceil(window.innerHeight / ROW_HEIGHT) + 2 * BUFFER;
  const first = Math.min(
    Math.max(0, Math.floor(list.scrollTop / ROW_HEIGHT) - BUFFER),
    Math.max(0, total - 1),
  );
  const last = Math.min(total, first + count);
  const used = last - first;

  // Spacers above and below keep the scroll height equal to all found parts.
  list.style.paddingTop = `${first * ROW_HEIGHT}px`;
  list.style.paddingBottom = `${(total - last) * ROW_HEIGHT}px`;

  while (rows.length < used) {
    const li = makeRow();
    rows.push(li);
    list.append(li);
  }
  for (let i = 0; i < rows.length; i++) {
    const li = rows[i];
    if (i < used) {
      const part = all[first + i];
      li.hidden = false;
      fillRow(li, part, overrides[part.id]);
    } else {
      li.hidden = true;
    }
  }
}

state.subscribe(() => {
  shown = findParts();
  found.textContent = `Found: ${shown.length}`;
  changed.textContent = `Changed: ${Object.keys(state.overrides).length}`;
  renderRows(shown);
});

// ---- Changing prices -------------------------------------------------------

/** Sets the price of a part. A price equal to the data is not a change. */
function setPrice(part: Part, cents: number): void {
  if (cents === part.price) {
    if (state.overrides[part.id] !== undefined) delete state.overrides[part.id];
  } else {
    state.overrides[part.id] = cents;
  }
}

const PRICE_RE = /^(\d+(\.\d*)?|\.\d+)$/;
const PERCENT_RE = /^-?(\d+(\.\d*)?|\.\d+)$/;

/** Reads a typed price. A value that is not above 0 shows the old price again. */
function commitPrice(input: HTMLInputElement): void {
  const id = input.closest("li")?.dataset.id;
  const part = id ? byId.get(id) : undefined;
  if (!part) return;

  const text = input.value.trim();
  const cents = PRICE_RE.test(text) ? Math.round(Number(text) * 100) : 0;
  if (cents >= 1) setPrice(part, cents);

  // The row may now show another part, for example after it stopped being changed.
  if (input.closest("li")?.dataset.id === part.id) {
    input.value = fmt(state.overrides[part.id] ?? part.price);
  }
}

list.addEventListener("change", (event) => {
  const target = event.target;
  if (target instanceof HTMLInputElement && target.classList.contains("price")) {
    commitPrice(target);
  }
});

list.addEventListener("keydown", (event) => {
  const target = event.target;
  if (event.key === "Enter" && target instanceof HTMLInputElement && target.classList.contains("price")) {
    commitPrice(target);
  }
});

list.addEventListener("click", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLButtonElement) || !target.classList.contains("reset")) return;
  const part = byId.get(target.closest("li")?.dataset.id ?? "");
  if (part) setPrice(part, part.price);
});

list.addEventListener("scroll", () => {
  // Scrolling can move the row of a field that is being typed in. Commit it first.
  const active = document.activeElement;
  if (active instanceof HTMLInputElement && active.classList.contains("price")) {
    active.blur();
  }
  renderRows(shown);
});

window.addEventListener("resize", () => renderRows(shown));

// ---- Filters ---------------------------------------------------------------

/** A new filter starts the list at the top. */
function changeFilter(change: () => void): void {
  list.scrollTop = 0;
  change();
}

search.addEventListener("input", () => changeFilter(() => {
  state.search = search.value;
}));
group.addEventListener("change", () => changeFilter(() => {
  state.group = group.value;
}));
only.addEventListener("change", () => changeFilter(() => {
  state.onlyChanged = only.checked;
}));

// ---- Changing many prices --------------------------------------------------

apply.addEventListener("click", () => {
  const text = percent.value.trim();
  if (!PERCENT_RE.test(text)) return;
  const change = Number(text);

  batch(state, () => {
    for (const part of shown) {
      const current = state.overrides[part.id] ?? part.price;
      const next = Math.round((current * (100 + change)) / 100);
      if (next >= 1) setPrice(part, next);
    }
  });
});

resetAll.addEventListener("click", () => {
  batch(state, () => {
    for (const id of Object.keys(state.overrides)) {
      delete state.overrides[id];
    }
  });
});
