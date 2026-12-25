import { computed, store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { parts, type Part } from "../data/parts";

/** A part with the price it had in the data, in cents. */
type Row = Part & { original: number };

/** Cents to dollars text, such as "3.20". */
function toDollars(cents: number): string {
  return (cents / 100).toFixed(2);
}

/** "3.20" becomes 320 cents. Null if it is not a number above 0. */
function parsePrice(text: string): number | null {
  const t = text.trim();
  if (!/^(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const cents = Math.round(Number(t) * 100);
  return cents > 0 ? cents : null;
}

/** "-2.5" becomes -2.5. Null if it is not a number. */
function parsePercent(text: string): number | null {
  const t = text.trim();
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  return Number(t);
}

const state = store({
  parts: parts.map((p): Row => ({ ...p, original: p.price })),
  search: "",
  group: "All",
  onlyChanged: false,
  percent: "",
  /** The parts that are found now. */
  visible: computed((): Row[] => {
    const words = state.search.toLowerCase().split(/\s+/).filter(w => w !== "");
    return state.parts.filter(
      row =>
        (state.group === "All" || row.group === state.group) &&
        (!state.onlyChanged || row.price !== row.original) &&
        words.every(w => row.name.toLowerCase().includes(w))
    );
  }),
  changedCount: computed((): number => state.parts.filter(row => row.price !== row.original).length),
});

function scrollListToTop() {
  document.querySelector<HTMLElement>("#parts")!.scrollTop = 0;
}

function commitPrice(row: Row, input: HTMLInputElement) {
  const cents = parsePrice(input.value);
  if (cents !== null) row.price = cents;
  // Show the price that is kept now, also when the typed text was not valid.
  input.value = toDollars(row.price);
}

function changePrices() {
  const percent = parsePercent(state.percent);
  if (percent === null || percent <= -100) return;
  for (const row of state.visible) {
    row.price = Math.max(1, Math.round((row.price * (100 + percent)) / 100));
  }
}

function resetAll() {
  for (const row of state.parts) row.price = row.original;
}

class PartsApp extends JodsElement {
  render() {
    return html`
      <h1>Prices of a hardware store</h1>

      <div class="controls">
        <label for="search">Search</label>
        <input
          id="search"
          type="search"
          .value=${state.search}
          @input=${(e: Event) => {
            state.search = (e.target as HTMLInputElement).value;
            scrollListToTop();
          }}
        />

        <label for="group">Group</label>
        <select
          id="group"
          .value=${state.group}
          @change=${(e: Event) => {
            state.group = (e.target as HTMLSelectElement).value;
            scrollListToTop();
          }}
        >
          <option value="All">All</option>
          <option value="Screws">Screws</option>
          <option value="Nuts">Nuts</option>
          <option value="Hooks">Hooks</option>
          <option value="Hinges">Hinges</option>
        </select>

        <input
          id="only-changed"
          type="checkbox"
          .checked=${state.onlyChanged}
          @change=${(e: Event) => {
            state.onlyChanged = (e.target as HTMLInputElement).checked;
            scrollListToTop();
          }}
        />
        <label for="only-changed">Only changed</label>
      </div>

      <div class="controls">
        <label for="percent">Percent</label>
        <input
          id="percent"
          inputmode="decimal"
          .value=${state.percent}
          @input=${(e: Event) => {
            state.percent = (e.target as HTMLInputElement).value;
          }}
        />
        <button type="button" @click=${changePrices}>Change prices</button>
        <button type="button" @click=${resetAll}>Reset all</button>
      </div>

      <p>Found: ${state.visible.length}</p>
      <p>Changed: ${state.changedCount}</p>

      <ul id="parts" class="parts" role="list" aria-label="Parts">
        ${state.visible.map(
          row => html`<li key=${row.id} role="listitem">
            <span class="name">${row.name}</span>
            <span class="group">${row.group}</span>
            <input
              class="price"
              aria-label="Price"
              inputmode="decimal"
              .value=${toDollars(row.price)}
              @keydown=${(e: KeyboardEvent) => {
                if (e.key === "Enter") commitPrice(row, e.target as HTMLInputElement);
              }}
              @change=${(e: Event) => commitPrice(row, e.target as HTMLInputElement)}
            />
            ${row.price !== row.original ? html`<span>was $${toDollars(row.original)}</span>` : null}
            ${row.price !== row.original
              ? html`<button type="button" @click=${() => (row.price = row.original)}>Reset</button>`
              : null}
          </li>`
        )}
      </ul>
    `;
  }
}
PartsApp.define("parts-app");

document.querySelector("#app")!.innerHTML = "<parts-app></parts-app>";
