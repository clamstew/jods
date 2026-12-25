import { store } from "jods";
import { batch } from "jods/batch";
import { html, render, type HtmlResult } from "jods/html";
import { parts } from "../data/parts";

// Row height in pixels. Each row in the list is exactly this tall (see style.css).
const ROW = 40;
// Rows kept in the page: some above the first visible row, and many below it.
const BUFFER = 20;
const WINDOW = 120;

type AppState = {
  search: string;
  group: string;
  onlyChanged: boolean;
  percent: string;
  /** Index in the found list of the first row that is in the page. */
  start: number;
  /** Part id -> new price in cents, only for parts whose price is not the one from the data. */
  changed: Record<string, number>;
  /** Part id -> text typed in the price field and not yet committed. */
  drafts: Record<string, string>;
};

const state = store<AppState>({
  search: "",
  group: "All",
  onlyChanged: false,
  percent: "",
  start: 0,
  changed: {},
  drafts: {},
});

const byId = new Map(parts.map((part, i) => [part.id, i]));
const lowerNames = parts.map(part => part.name.toLowerCase());
const groups = ["All", "Screws", "Nuts", "Hooks", "Hinges"];

/** Index into `parts` of every part that is found now, in the order of the data. */
function foundIndexes(): number[] {
  const words = state.search.toLowerCase().split(/\s+/).filter(word => word !== "");
  const group = state.group;
  const onlyChanged = state.onlyChanged;
  const changed = state.changed;
  const found: number[] = [];
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (group !== "All" && part.group !== group) continue;
    if (onlyChanged && !Object.hasOwn(changed, part.id)) continue;
    const name = lowerNames[i];
    if (words.every(word => name.includes(word))) found.push(i);
  }
  return found;
}

/** "3.20" from 320 cents. */
function formatPrice(cents: number): string {
  return (cents / 100).toFixed(2);
}

/** Cents from text such as "3.2" or "3.20". Null when it is not a number above 0. */
function parsePrice(text: string): number | null {
  const t = text.trim();
  if (!/^(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const cents = Math.round(Number(t) * 100);
  return cents >= 1 && cents <= 1_000_000_000 ? cents : null;
}

/** A percent such as 10 or -2.5. Null when it is empty, not a number, or -100 or lower. */
function parsePercent(text: string): number | null {
  const t = text.trim();
  if (t === "") return null;
  const p = Number(t);
  return Number.isFinite(p) && p > -100 ? p : null;
}

/** Puts the list back at the top, for when the search, the group or the checkbox changes. */
function setFilter(patch: Partial<AppState>) {
  batch(state, () => {
    Object.assign(state, patch);
    state.start = 0;
  });
  const list = document.getElementById("parts");
  if (list) list.scrollTop = 0;
}

/** Commits what is in the price field: a valid number changes the price, anything else shows the old one. */
function commitPrice(id: string, text: string) {
  const index = byId.get(id);
  if (index === undefined) return;
  const part = parts[index];
  const hasDraft = Object.hasOwn(state.drafts, id);
  const cents = parsePrice(text);
  const current = state.changed[id] ?? part.price;
  if (!hasDraft && cents === current) return; // nothing was typed and nothing changed
  batch(state, () => {
    if (hasDraft) {
      const drafts = { ...state.drafts };
      delete drafts[id];
      state.drafts = drafts;
    }
    if (cents === null || cents === current) return;
    const next = { ...state.changed };
    if (cents === part.price) delete next[id];
    else next[id] = cents;
    state.changed = next;
  });
}

function resetOne(id: string) {
  if (!Object.hasOwn(state.changed, id)) return;
  const next = { ...state.changed };
  delete next[id];
  state.changed = next;
}

function resetAll() {
  batch(state, () => {
    state.changed = {};
    state.drafts = {};
  });
}

/** Changes the price of every found part by the percent in the field. */
function changePrices() {
  const p = parsePercent(state.percent);
  if (p === null) return;
  const next = { ...state.changed };
  for (const i of foundIndexes()) {
    const part = parts[i];
    const current = next[part.id] ?? part.price;
    const cents = Math.max(1, Math.round((current * (100 + p)) / 100));
    if (cents === part.price) delete next[part.id];
    else next[part.id] = cents;
  }
  state.changed = next;
}

function onListScroll(event: Event) {
  const list = event.target as HTMLElement;
  const first = Math.floor(list.scrollTop / ROW);
  const start = Math.max(0, first - BUFFER);
  if (start !== state.start) state.start = start;
}

function row(index: number): HtmlResult {
  const part = parts[index];
  const isChanged = Object.hasOwn(state.changed, part.id);
  const draft = state.drafts[part.id];
  const shown = state.changed[part.id] ?? part.price;
  return html`<li key=${part.id} role="listitem">
    <span class="name">${part.name}</span>
    <span class="group">${part.group}</span>
    <input
      type="text"
      inputmode="decimal"
      aria-label="Price"
      .value=${draft ?? formatPrice(shown)}
      @input=${(e: Event & { target: any }) => {
        state.drafts = { ...state.drafts, [part.id]: e.target.value };
      }}
      @keydown=${(e: Event & { key?: string; target: any }) => {
        if (e.key === "Enter") commitPrice(part.id, e.target.value);
      }}
      @blur=${(e: Event & { target: any }) => commitPrice(part.id, e.target.value)}
    />
    ${isChanged
      ? html`<span class="was">was $${formatPrice(part.price)}</span>
          <button type="button" @click=${() => resetOne(part.id)}>Reset</button>`
      : null}
  </li>`;
}

function view(): HtmlResult {
  const found = foundIndexes();
  const n = found.length;
  const start = Math.min(state.start, n);
  const end = Math.min(n, start + WINDOW);
  const rows: HtmlResult[] = [];
  for (let k = start; k < end; k++) rows.push(row(found[k]));
  const changedCount = Object.keys(state.changed).length;

  return html`
    <h1>Prices of a hardware store</h1>
    <div class="bar">
      <input
        type="search"
        aria-label="Search"
        placeholder="Search"
        .value=${state.search}
        @input=${(e: Event & { target: any }) => setFilter({ search: e.target.value })}
      />
      <select aria-label="Group" @change=${(e: Event & { target: any }) => setFilter({ group: e.target.value })}>
        ${groups.map(
          group => html`<option value=${group} ?selected=${group === state.group}>${group}</option>`
        )}
      </select>
      <label><input
        type="checkbox"
        aria-label="Only changed"
        .checked=${state.onlyChanged}
        @change=${(e: Event & { target: any }) => setFilter({ onlyChanged: e.target.checked })}
      /> Only changed</label>
    </div>
    <div class="bar">
      <label>Percent <input
        type="number"
        step="any"
        aria-label="Percent"
        .value=${state.percent}
        @input=${(e: Event & { target: any }) => {
          state.percent = e.target.value;
        }}
      /></label>
      <button type="button" @click=${changePrices}>Change prices</button>
      <button type="button" @click=${resetAll}>Reset all</button>
    </div>
    <p>Found: ${n}</p>
    <p>Changed: ${changedCount}</p>
    <ul
      id="parts"
      role="list"
      aria-label="Parts"
      style=${`padding-top:${start * ROW}px;padding-bottom:${(n - end) * ROW}px`}
      @scroll=${onListScroll}
    >${rows}</ul>
  `;
}

const app = document.querySelector<HTMLElement>("#app")!;
state.subscribe(() => render(app, view()));
