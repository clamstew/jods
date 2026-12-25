import { store } from "jods";
import { reconcileList } from "jods/list";
import { parts, type Part } from "../data/parts";

const GROUPS = ["All", "Screws", "Nuts", "Hooks", "Hinges"];

// Prices in the data are in cents. Each part's name is lowercased once, for the search.
const entries = parts.map(part => ({ part, text: part.name.toLowerCase() }));
const byId = new Map<string, Part>(parts.map(part => [part.id, part]));

// Only the changed prices are kept, by part id, in cents. A price equal to the data is never stored.
const state = store({
  search: "",
  group: "All",
  onlyChanged: false,
  changes: {} as Record<string, number>,
});

// ---- Page -----------------------------------------------------------------

const app = document.querySelector<HTMLDivElement>("#app")!;
app.innerHTML = `
  <h1>Prices of a hardware store</h1>
  <div class="controls">
    <label for="search">Search</label>
    <input id="search" type="search" autocomplete="off">
    <label for="group">Group</label>
    <select id="group">${GROUPS.map(g => `<option>${g}</option>`).join("")}</select>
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
  <p id="changedCount"></p>
  <ul id="list" role="list" aria-label="Parts"></ul>
`;

const searchInput = document.querySelector<HTMLInputElement>("#search")!;
const groupSelect = document.querySelector<HTMLSelectElement>("#group")!;
const onlyCheckbox = document.querySelector<HTMLInputElement>("#only")!;
const percentInput = document.querySelector<HTMLInputElement>("#percent")!;
const applyButton = document.querySelector<HTMLButtonElement>("#apply")!;
const resetAllButton = document.querySelector<HTMLButtonElement>("#resetAll")!;
const foundText = document.querySelector<HTMLParagraphElement>("#found")!;
const changedText = document.querySelector<HTMLParagraphElement>("#changedCount")!;
const list = document.querySelector<HTMLUListElement>("#list")!;

// ---- Helpers ----------------------------------------------------------------

function fmt(cents: number): string {
  return (cents / 100).toFixed(2);
}

/** "3.20" -> 320. Anything that is not a number above 0 gives null. */
function parseCents(text: string): number | null {
  const t = text.trim();
  if (!/^(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const cents = Math.round(parseFloat(t) * 100);
  return cents >= 1 ? cents : null;
}

/** Writes one price. A price equal to the data removes the change. */
function writeChange(id: string, cents: number | undefined) {
  const next = { ...state.changes };
  if (cents === undefined || cents === byId.get(id)!.price) delete next[id];
  else next[id] = cents;
  state.changes = next;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  return node;
}

// ---- Filtering ----------------------------------------------------------------

function foundParts(): Part[] {
  const words = state.search.toLowerCase().split(/\s+/).filter(Boolean);
  const group = state.group;
  const onlyChanged = state.onlyChanged;
  const changes = state.changes;
  const found: Part[] = [];
  for (const { part, text } of entries) {
    if (group !== "All" && part.group !== group) continue;
    if (onlyChanged && changes[part.id] === undefined) continue;
    if (words.some(word => !text.includes(word))) continue;
    found.push(part);
  }
  return found;
}

// ---- Rows -----------------------------------------------------------------

type Row = {
  li: HTMLLIElement;
  input: HTMLInputElement;
  was: HTMLSpanElement;
  reset: HTMLButtonElement;
  shown: number; // the price in cents this row last showed; NaN at first
};

const rows = new Map<string, Row>();

function createRow(part: Part): Row {
  const li = el("li", "part");
  const name = el("span", "name");
  name.textContent = part.name;
  const group = el("span", "group");
  group.textContent = part.group;
  const input = el("input", "price");
  input.type = "text";
  input.inputMode = "decimal";
  input.setAttribute("aria-label", "Price");
  const was = el("span", "was");
  was.hidden = true;
  const reset = el("button", "reset");
  reset.type = "button";
  reset.textContent = "Reset";
  reset.hidden = true;
  li.append(name, group, input, was, reset);

  const row: Row = { li, input, was, reset, shown: NaN };

  const commit = () => {
    const cur = state.changes[part.id] ?? part.price;
    const cents = parseCents(input.value);
    if (cents === null) {
      input.value = fmt(cur); // not a valid price: show the old one again
      return;
    }
    if (cents !== cur) writeChange(part.id, cents);
    input.value = fmt(cents);
  };
  input.addEventListener("keydown", event => {
    if (event.key === "Enter") commit();
  });
  input.addEventListener("blur", commit);
  reset.addEventListener("click", () => writeChange(part.id, undefined));

  return row;
}

function updateRow(row: Row, part: Part, cur: number) {
  if (cur === row.shown) return;
  row.shown = cur;
  // A field that has the focus is left alone: the owner may be typing in it.
  if (document.activeElement !== row.input) row.input.value = fmt(cur);
  const changed = cur !== part.price;
  row.was.textContent = changed ? `was $${fmt(part.price)}` : "";
  row.was.hidden = !changed;
  row.reset.hidden = !changed;
}

// ---- Drawing ----------------------------------------------------------------

let lastFilter = "";

function draw() {
  const found = foundParts();
  const changes = state.changes;

  foundText.textContent = `Found: ${found.length}`;
  changedText.textContent = `Changed: ${Object.keys(changes).length}`;

  // A new search, group or checkbox starts the list at the top. Price changes keep the scroll.
  const filter = JSON.stringify([state.search, state.group, state.onlyChanged]);
  const newFilter = filter !== lastFilter;
  lastFilter = filter;
  const scrollTop = list.scrollTop;

  reconcileList(list, found, part => part.id, (part, _index, node) => {
    let row = rows.get(part.id);
    if (!row) {
      row = createRow(part);
      rows.set(part.id, row);
    }
    updateRow(row, part, changes[part.id] ?? part.price);
    return row.li;
  });

  list.scrollTop = newFilter ? 0 : scrollTop;
}

// ---- Events -----------------------------------------------------------------

searchInput.addEventListener("input", () => {
  state.search = searchInput.value;
});
groupSelect.addEventListener("change", () => {
  state.group = groupSelect.value;
});
onlyCheckbox.addEventListener("change", () => {
  state.onlyChanged = onlyCheckbox.checked;
});

applyButton.addEventListener("click", () => {
  const text = percentInput.value.trim();
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(text)) return; // empty or not a number: nothing changes
  const basisPoints = Math.round(parseFloat(text) * 100); // 10 -> 1000, -2.5 -> -250
  const next = { ...state.changes };
  for (const part of foundParts()) {
    const cur = next[part.id] ?? part.price;
    const cents = Math.max(1, Math.round((cur * (10000 + basisPoints)) / 10000));
    if (cents === part.price) delete next[part.id];
    else next[part.id] = cents;
  }
  state.changes = next;
});

resetAllButton.addEventListener("click", () => {
  state.changes = {};
});

// Runs now, and again after each change of the state that draw() reads.
state.subscribe(draw);
