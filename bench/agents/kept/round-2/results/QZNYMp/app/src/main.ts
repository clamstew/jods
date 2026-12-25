import { store } from "jods";
import { html, render } from "jods/html";
import { parts, type Part } from "../data/parts";

const GROUPS = ["All", "Screws", "Nuts", "Hooks", "Hinges"];

/** Lower-case names, same order as `parts`, so the search does not lower-case 4800 names each time. */
const lowerNames = parts.map(p => p.name.toLowerCase());
const byId = new Map<string, Part>(parts.map(p => [p.id, p]));

/** Only the prices that differ from the data are kept here, in cents. */
const state = store({
  query: "",
  group: "All",
  onlyChanged: false,
  overrides: {} as Record<string, number>,
});

const app = document.querySelector<HTMLDivElement>("#app")!;

/** Set before a change that moves the list back to the top. */
let scrollToTop = false;

function fmt(cents: number): string {
  return (cents / 100).toFixed(2);
}

function currentCents(part: Part): number {
  return state.overrides[part.id] ?? part.price;
}

/** "3.20" -> 320. Null if it is not a number above 0 with at most a cent of meaning. */
function parseCents(text: string): number | null {
  const s = text.trim();
  if (!/^(\d+\.?\d*|\.\d+)$/.test(s)) return null;
  const cents = Math.round(Number((Number(s) * 100).toFixed(6)));
  return Number.isSafeInteger(cents) && cents >= 1 ? cents : null;
}

function visibleParts(): Part[] {
  const words = state.query.toLowerCase().split(/\s+/).filter(Boolean);
  const group = state.group;
  const onlyChanged = state.onlyChanged;
  const overrides = state.overrides;
  const out: Part[] = [];
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (group !== "All" && part.group !== group) continue;
    if (onlyChanged && overrides[part.id] === undefined) continue;
    const name = lowerNames[i];
    if (!words.every(w => name.includes(w))) continue;
    out.push(part);
  }
  return out;
}

function setPrice(part: Part, cents: number) {
  if (currentCents(part) === cents) return;
  const next = { ...state.overrides };
  if (cents === part.price) delete next[part.id];
  else next[part.id] = cents;
  state.overrides = next;
}

function setFromInput(part: Part, input: HTMLInputElement) {
  const cents = parseCents(input.value);
  if (cents !== null) setPrice(part, cents);
  // Show the price that is in effect now, so an invalid entry is undone.
  input.value = fmt(currentCents(part));
}

function resetOne(part: Part) {
  setPrice(part, part.price);
}

function resetAll() {
  state.overrides = {};
}

function applyPercent() {
  const text = document.querySelector<HTMLInputElement>("#percent")!.value.trim();
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(text)) return;
  const percent = Number(text);
  if (!Number.isFinite(percent) || percent <= -100) return;

  const next = { ...state.overrides };
  for (const part of visibleParts()) {
    const current = next[part.id] ?? part.price;
    // Round to the cent; at least one cent so a price never becomes 0.
    const target = Math.max(1, Math.round(Number((current * (100 + percent) / 100).toFixed(6))));
    if (target === part.price) delete next[part.id];
    else next[part.id] = target;
  }
  state.overrides = next;
}

function view(shown: Part[]) {
  const changedCount = Object.keys(state.overrides).length;
  return html`
    <h1>Prices of a hardware store</h1>

    <div class="bar">
      <label>Search <input type="search" .value=${state.query}
        @input=${(e: Event) => {
          scrollToTop = true;
          state.query = (e.target as HTMLInputElement).value;
        }} /></label>
      <label>Group <select @change=${(e: Event) => {
          const value = (e.target as HTMLSelectElement).value;
          if (value === state.group) return;
          scrollToTop = true;
          state.group = value;
        }}>
        ${GROUPS.map(g => html`<option value=${g} ?selected=${g === state.group}>${g}</option>`)}
      </select></label>
      <label><input type="checkbox" .checked=${state.onlyChanged}
        @change=${(e: Event) => {
          scrollToTop = true;
          state.onlyChanged = (e.target as HTMLInputElement).checked;
        }} /> Only changed</label>
    </div>

    <div class="bar">
      <label>Percent <input id="percent" type="text" inputmode="decimal" /></label>
      <button @click=${applyPercent}>Change prices</button>
      <button @click=${resetAll}>Reset all</button>
    </div>

    <p>Found: ${shown.length}</p>
    <p>Changed: ${changedCount}</p>

    <ul id="parts" role="list" aria-label="Parts">
      ${shown.map(part => {
        const cents = currentCents(part);
        const changed = cents !== part.price;
        return html`<li role="listitem" key=${part.id}>
          <span class="name">${part.name}</span>
          <span class="group">${part.group}</span>
          <input aria-label="Price" inputmode="decimal" .value=${fmt(cents)}
            @change=${(e: Event) => setFromInput(part, e.target as HTMLInputElement)}
            @keydown=${(e: Event) => {
              if ((e as KeyboardEvent).key === "Enter") setFromInput(part, e.target as HTMLInputElement);
            }} />
          ${changed
            ? html`<span class="was">was $${fmt(part.price)}</span>
                <button @click=${() => resetOne(part)}>Reset</button>`
            : null}
        </li>`;
      })}
    </ul>
  `;
}

function paint() {
  const shown = visibleParts();
  render(app, view(shown));
  if (scrollToTop) {
    scrollToTop = false;
    document.querySelector<HTMLElement>("#parts")!.scrollTop = 0;
  }
}

// Runs once now, and again after every change of the state.
state.subscribe(paint);
