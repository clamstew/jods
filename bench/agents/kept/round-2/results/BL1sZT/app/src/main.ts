import { store } from "jods";
import { reconcileList } from "jods/list";
import { parts, type Part } from "../data/parts";

/** Changed prices in cents, by part id. Only parts whose price differs from the data are here. */
type Overrides = Record<string, number>;

const GROUPS = ["Screws", "Nuts", "Hooks", "Hinges"];
const lowerNames = parts.map(p => p.name.toLowerCase());

const state = store({
  search: "",
  group: "All",
  onlyChanged: false,
  overrides: {} as Overrides,
});

const $ = <T extends Element>(selector: string) => document.querySelector<T>(selector)!;

$("#app").innerHTML = `
<h1>Prices of a hardware store</h1>
<div class="bar">
  <label>Search <input id="search" type="text" aria-label="Search" autocomplete="off" /></label>
  <label>Group <select id="group" aria-label="Group">
    <option>All</option>${GROUPS.map(g => `<option>${g}</option>`).join("")}
  </select></label>
  <label><input id="only" type="checkbox" aria-label="Only changed" /> Only changed</label>
</div>
<div class="bar">
  <label>Percent <input id="percent" type="text" inputmode="decimal" aria-label="Percent" autocomplete="off" /></label>
  <button id="apply" type="button">Change prices</button>
  <button id="resetAll" type="button">Reset all</button>
</div>
<div class="counts"><span id="found"></span> <span id="changed"></span></div>
<ul id="parts" role="list" aria-label="Parts"></ul>
`;

const searchEl = $<HTMLInputElement>("#search");
const groupEl = $<HTMLSelectElement>("#group");
const onlyEl = $<HTMLInputElement>("#only");
const percentEl = $<HTMLInputElement>("#percent");
const applyEl = $<HTMLButtonElement>("#apply");
const resetAllEl = $<HTMLButtonElement>("#resetAll");
const foundEl = $<HTMLSpanElement>("#found");
const changedEl = $<HTMLSpanElement>("#changed");
const listEl = $<HTMLUListElement>("#parts");

const fmt = (cents: number): string => (cents / 100).toFixed(2);

/** A price the owner typed, in cents, or null if it is not a number above 0. */
function parseCents(text: string): number | null {
  const t = text.trim();
  if (t === "") return null;
  const n = Number(t);
  if (!Number.isFinite(n) || n <= 0) return null;
  const cents = Math.round(n * 100);
  return cents > 0 ? cents : null;
}

function effective(p: Part, ov: Overrides): number {
  return Object.hasOwn(ov, p.id) ? ov[p.id] : p.price;
}

/** A copy of the overrides with one part set to `cents`. Back to the data price, the part is removed. */
function withPrice(ov: Overrides, p: Part, cents: number): Overrides {
  const next: Overrides = { ...ov };
  if (cents === p.price) delete next[p.id];
  else next[p.id] = cents;
  return next;
}

function filterParts(search: string, group: string, onlyChanged: boolean, ov: Overrides): Part[] {
  const words = search.toLowerCase().split(/\s+/).filter(w => w !== "");
  const out: Part[] = [];
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (group !== "All" && p.group !== group) continue;
    if (onlyChanged && !Object.hasOwn(ov, p.id)) continue;
    const name = lowerNames[i];
    if (words.every(w => name.includes(w))) out.push(p);
  }
  return out;
}

type Row = {
  li: HTMLLIElement;
  input: HTMLInputElement;
  was: HTMLSpanElement;
  reset: HTMLButtonElement;
};

const rows = new WeakMap<Element, Row>();

function makeRow(p: Part): Row {
  const li = document.createElement("li");

  const name = document.createElement("span");
  name.className = "name";
  name.textContent = p.name;

  const group = document.createElement("span");
  group.className = "group";
  group.textContent = p.group;

  const input = document.createElement("input");
  input.type = "text";
  input.inputMode = "decimal";
  input.className = "price";
  input.setAttribute("aria-label", "Price");
  input.autocomplete = "off";

  const was = document.createElement("span");
  was.className = "was";

  const reset = document.createElement("button");
  reset.type = "button";
  reset.textContent = "Reset";

  li.append(name, group, input);

  // Counts when the owner presses Enter or leaves the field.
  const commit = (): void => {
    const cur = effective(p, state.overrides);
    const cents = parseCents(input.value);
    if (cents !== null && cents !== cur) state.overrides = withPrice(state.overrides, p, cents);
    input.value = fmt(effective(p, state.overrides));
  };
  input.addEventListener("change", commit);
  input.addEventListener("keydown", e => {
    if (e.key === "Enter") commit();
  });

  reset.addEventListener("click", () => {
    state.overrides = withPrice(state.overrides, p, p.price);
  });

  const row: Row = { li, input, was, reset };
  rows.set(li, row);
  return row;
}

function paintRow(row: Row, p: Part, ov: Overrides): void {
  const cur = effective(p, ov);
  const text = fmt(cur);
  // Do not overwrite what the owner is typing right now.
  if (document.activeElement !== row.input && row.input.value !== text) row.input.value = text;

  if (cur !== p.price) {
    row.was.textContent = `was $${fmt(p.price)}`;
    if (!row.was.isConnected) row.li.append(row.was, row.reset);
  } else {
    row.was.remove();
    row.reset.remove();
  }
}

function paint(): void {
  const ov = state.overrides;
  const shown = filterParts(state.search, state.group, state.onlyChanged, ov);
  foundEl.textContent = `Found: ${shown.length}`;
  changedEl.textContent = `Changed: ${Object.keys(ov).length}`;
  reconcileList<Part, HTMLLIElement>(listEl, shown, p => p.id, (p, _i, node) => {
    const row = (node && rows.get(node)) || makeRow(p);
    paintRow(row, p, ov);
    return row.li;
  });
}

function applyPercent(): void {
  const text = percentEl.value.trim();
  if (text === "") return;
  const pct = Number(text);
  if (!Number.isFinite(pct)) return;

  const ov = state.overrides;
  const next: Overrides = { ...ov };
  for (const p of filterParts(state.search, state.group, state.onlyChanged, ov)) {
    const cents = Math.round((effective(p, ov) * (100 + pct)) / 100);
    if (!Number.isFinite(cents) || cents <= 0) continue; // keep the price if the result is not above 0
    if (cents === p.price) delete next[p.id];
    else next[p.id] = cents;
  }
  state.overrides = next;
}

searchEl.addEventListener("input", () => {
  state.search = searchEl.value;
  listEl.scrollTop = 0;
});
groupEl.addEventListener("change", () => {
  state.group = groupEl.value;
  listEl.scrollTop = 0;
});
onlyEl.addEventListener("change", () => {
  state.onlyChanged = onlyEl.checked;
  listEl.scrollTop = 0;
});
applyEl.addEventListener("click", applyPercent);
resetAllEl.addEventListener("click", () => {
  state.overrides = {};
});

state.subscribe(paint);
