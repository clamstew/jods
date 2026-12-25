import { onUpdate, store } from "jods";
import { html, render } from "jods/html";
import { parts, type Part } from "../data/parts";

// The list only draws the parts that are on screen (plus some extra above and below),
// so 4800 parts stay quick. ROW must match the li height in style.css.
const ROW = 40;
const OVERSCAN = 10;

document.querySelector<HTMLDivElement>("#app")!.innerHTML = `
  <h1>Prices of a hardware store</h1>
  <p>
    <label for="search">Search</label>
    <input id="search" type="text" autocomplete="off" />
  </p>
  <p>
    <label for="group">Group</label>
    <select id="group">
      <option>All</option><option>Screws</option><option>Nuts</option><option>Hooks</option><option>Hinges</option>
    </select>
    <label><input id="only" type="checkbox" /> Only changed</label>
  </p>
  <p>
    <label for="percent">Percent</label>
    <input id="percent" type="text" inputmode="decimal" autocomplete="off" />
    <button id="change" type="button">Change prices</button>
    <button id="resetAll" type="button">Reset all</button>
  </p>
  <p id="found"></p>
  <p id="changed"></p>
  <div id="scroller">
    <ul id="parts" role="list" aria-label="Parts"></ul>
  </div>
`;

const $ = <T extends Element>(selector: string) => document.querySelector<T>(selector)!;
const search = $<HTMLInputElement>("#search");
const group = $<HTMLSelectElement>("#group");
const only = $<HTMLInputElement>("#only");
const percent = $<HTMLInputElement>("#percent");
const change = $<HTMLButtonElement>("#change");
const resetAll = $<HTMLButtonElement>("#resetAll");
const foundEl = $<HTMLParagraphElement>("#found");
const changedEl = $<HTMLParagraphElement>("#changed");
const scroller = $<HTMLDivElement>("#scroller");
const ul = $<HTMLUListElement>("#parts");

const byId = new Map<string, Part>(parts.map((p): [string, Part] => [p.id, p]));
const searchable = parts.map((part) => ({ part, text: part.name.toLowerCase() }));

/** The state. `changed` holds prices in cents, only for parts whose price is not the one from the data. */
const app = store({
  query: "",
  group: "All",
  onlyChanged: false,
  changed: {} as Record<string, number>,
});

// Every change of `changed` goes through setChanged, so the cache of found() knows when it moved.
let changedVersion = 0;
function setChanged(next: Record<string, number>) {
  changedVersion++;
  app.changed = next;
}

let cache: { query: string; group: string; onlyChanged: boolean; version: number; list: Part[] } | undefined;

/** The parts that are found now, in the order of the data. */
function found(): Part[] {
  const { query, group: g, onlyChanged } = app;
  const version = onlyChanged ? changedVersion : 0;
  if (cache && cache.query === query && cache.group === g && cache.onlyChanged === onlyChanged && cache.version === version) {
    return cache.list;
  }
  const words = query.toLowerCase().split(/\s+/).filter((w) => w !== "");
  const changed = app.changed;
  const list: Part[] = [];
  for (const { part, text } of searchable) {
    if (g !== "All" && part.group !== g) continue;
    if (onlyChanged && !(part.id in changed)) continue;
    if (!words.every((w) => text.includes(w))) continue;
    list.push(part);
  }
  cache = { query, group: g, onlyChanged, version, list };
  return list;
}

const dollars = (cents: number) => (cents / 100).toFixed(2);

/** "3.20", "3", "3." or ".5" give cents. Anything else, or 0, gives null. */
function parseDollars(text: string): number | null {
  const t = text.trim();
  if (!/^(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const cents = Math.round(Number(t) * 100);
  return cents > 0 ? cents : null;
}

function priceOf(part: Part, changed: Record<string, number>): number {
  return part.id in changed ? changed[part.id] : part.price;
}

function setPrice(part: Part, cents: number) {
  if (cents === priceOf(part, app.changed)) return;
  const next = { ...app.changed };
  if (cents === part.price) delete next[part.id];
  else next[part.id] = cents;
  setChanged(next);
}

function resetOne(id: string) {
  if (!(id in app.changed)) return;
  const next = { ...app.changed };
  delete next[id];
  setChanged(next);
}

/** Called after Enter or when the field loses focus. */
function commit(input: HTMLInputElement) {
  const part = byId.get(input.closest("li")?.dataset.id ?? "");
  if (!part) return;
  const cents = parseDollars(input.value);
  if (cents !== null) setPrice(part, cents);
  input.value = dollars(priceOf(part, app.changed));
}

const row = (part: Part, top: number, isChanged: boolean) => html`<li key=${part.id} data-id=${part.id} style=${`top: ${top}px`}>
  <span class="name">${part.name}</span>
  <span class="group">${part.group}</span>
  <input class="price" type="text" inputmode="decimal" aria-label="Price" />
  ${isChanged && html`<span class="was">was $${dollars(part.price)}</span>`}
  ${isChanged && html`<button type="button" class="reset">Reset</button>`}
</li>`;

/** Draws the rows that are on screen. Runs after each change of the state, and when the list scrolls. */
function draw() {
  const changed = app.changed;
  const shown = found();
  const n = shown.length;
  const top = scroller.scrollTop;
  const first = Math.min(Math.max(0, Math.floor(top / ROW) - OVERSCAN), n);
  const last = Math.min(n, Math.max(first, Math.ceil((top + scroller.clientHeight) / ROW) + OVERSCAN));

  ul.style.height = `${n * ROW}px`;
  render(
    ul,
    html`${shown.slice(first, last).map((part, k) => row(part, (first + k) * ROW, part.id in changed))}`,
  );

  // The field keeps what the owner is typing. Other fields show the price that counts now.
  for (const li of ul.querySelectorAll("li")) {
    const input = li.querySelector("input")!;
    const part = byId.get(li.dataset.id ?? "");
    if (!part || input === document.activeElement) continue;
    const want = dollars(priceOf(part, changed));
    if (input.value !== want) input.value = want;
  }

  foundEl.textContent = `Found: ${n}`;
  changedEl.textContent = `Changed: ${Object.keys(changed).length}`;
}

search.addEventListener("input", () => {
  scroller.scrollTop = 0;
  app.query = search.value;
});
group.addEventListener("change", () => {
  scroller.scrollTop = 0;
  app.group = group.value;
});
only.addEventListener("change", () => {
  scroller.scrollTop = 0;
  app.onlyChanged = only.checked;
});

change.addEventListener("click", () => {
  const text = percent.value.trim();
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(text)) return;
  const pct = Number(text);
  const next = { ...app.changed };
  for (const part of found()) {
    const current = priceOf(part, next);
    // Rounded to the cent. A price that would not be above 0 is left as it is.
    const result = Math.round(Number(((current * (100 + pct)) / 100).toFixed(6)));
    if (result < 1) continue;
    if (result === part.price) delete next[part.id];
    else next[part.id] = result;
  }
  setChanged(next);
});

resetAll.addEventListener("click", () => setChanged({}));

ul.addEventListener("change", (e) => {
  const t = e.target;
  if (t instanceof HTMLInputElement && t.classList.contains("price")) commit(t);
});
ul.addEventListener("keydown", (e) => {
  const t = e.target;
  if (e.key === "Enter" && t instanceof HTMLInputElement && t.classList.contains("price")) commit(t);
});
ul.addEventListener("click", (e) => {
  const t = e.target;
  if (t instanceof HTMLButtonElement && t.classList.contains("reset")) {
    resetOne(t.closest("li")?.dataset.id ?? "");
  }
});

scroller.addEventListener("scroll", () => draw());

onUpdate(app, () => draw());
