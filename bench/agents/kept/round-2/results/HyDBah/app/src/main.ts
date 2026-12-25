import { store } from "jods";
import { batch } from "jods/batch";
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { parts } from "../data/parts";

type Item = {
  id: string;
  name: string;
  group: string;
  /** Price from the data, in cents. */
  base: number;
  /** Current price, in cents. */
  price: number;
  /** Lower-case name, used by the search. */
  search: string;
};

const GROUPS = ["All", "Screws", "Nuts", "Hooks", "Hinges"];

const state = store({
  items: parts.map(
    (part): Item => ({
      id: part.id,
      name: part.name,
      group: part.group,
      base: part.price,
      price: part.price,
      search: part.name.toLowerCase(),
    })
  ),
  query: "",
  group: "All",
  onlyChanged: false,
  percent: "",
});

/** Cents to the text of a price field, such as "3.20". */
function toMoney(cents: number): string {
  return (cents / 100).toFixed(2);
}

/** Text of a price field to cents. Null if it is not a number above 0. */
function parsePrice(text: string): number | null {
  const dollars = Number(text.trim());
  if (!Number.isFinite(dollars) || dollars <= 0) return null;
  const cents = Math.round(dollars * 100);
  return cents >= 1 ? cents : null;
}

function isChanged(item: Item): boolean {
  return item.price !== item.base;
}

function visibleItems(): Item[] {
  const words = state.query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter((word) => word !== "");
  return state.items.filter((item) => {
    if (state.group !== "All" && item.group !== state.group) return false;
    if (state.onlyChanged && !isChanged(item)) return false;
    return words.every((word) => item.search.includes(word));
  });
}

function commitPrice(item: Item, input: HTMLInputElement): void {
  const cents = parsePrice(input.value);
  if (cents !== null) item.price = cents;
  // Show the real price again, also when the typed text was refused.
  input.value = toMoney(item.price);
}

function changePrices(): void {
  const text = state.percent.trim();
  if (text === "") return;
  const percent = Number(text);
  if (!Number.isFinite(percent)) return;
  const found = visibleItems();
  batch(state, () => {
    for (const item of found) {
      const next = Math.round((item.price * (100 + percent)) / 100);
      // A price is never below one cent.
      if (Number.isFinite(next)) item.price = Math.max(1, next);
    }
  });
}

function resetAll(): void {
  batch(state, () => {
    for (const item of state.items) item.price = item.base;
  });
}

class PriceList extends JodsElement {
  /** Set when a filter changes: the list goes back to the top after the next render. */
  resetScroll = false;

  onrender() {
    if (this.resetScroll) {
      this.resetScroll = false;
      const list = this.querySelector("ul");
      if (list) list.scrollTop = 0;
    }
  }

  setQuery(value: string) {
    if (value !== state.query) {
      this.resetScroll = true;
      state.query = value;
    }
  }

  setGroup(value: string) {
    if (value !== state.group) {
      this.resetScroll = true;
      state.group = value;
    }
  }

  setOnlyChanged(value: boolean) {
    this.resetScroll = true;
    state.onlyChanged = value;
  }

  row(item: Item) {
    const changed = isChanged(item);
    return html`<li key=${item.id} role="listitem" class="part">
      <span class="name">${item.name}</span>
      <span class="group">${item.group}</span>
      <input
        type="text"
        inputmode="decimal"
        aria-label="Price"
        class="price"
        .value=${toMoney(item.price)}
        @change=${(e) => commitPrice(item, e.target)}
        @keydown=${(e) => {
          if (e.key === "Enter") commitPrice(item, e.target);
        }}
      />
      ${changed
        ? html`<span class="was">was $${toMoney(item.base)}</span>
            <button type="button" @click=${() => (item.price = item.base)}>Reset</button>`
        : null}
    </li>`;
  }

  render() {
    const shown = visibleItems();
    const changedCount = state.items.filter(isChanged).length;

    return html`
      <h1>Prices of a hardware store</h1>
      <div class="toolbar">
        <label for="search">Search</label>
        <input
          id="search"
          type="search"
          .value=${state.query}
          @input=${(e) => this.setQuery(e.target.value)}
        />
        <label for="group">Group</label>
        <select id="group" @change=${(e) => this.setGroup(e.target.value)}>
          ${GROUPS.map(
            (group) =>
              html`<option value=${group} .selected=${group === state.group}>${group}</option>`
          )}
        </select>
        <input
          id="only-changed"
          type="checkbox"
          .checked=${state.onlyChanged}
          @change=${(e) => this.setOnlyChanged(e.target.checked)}
        />
        <label for="only-changed">Only changed</label>
      </div>
      <div class="toolbar">
        <label for="percent">Percent</label>
        <input
          id="percent"
          type="number"
          step="any"
          .value=${state.percent}
          @input=${(e) => (state.percent = e.target.value)}
        />
        <button type="button" @click=${changePrices}>Change prices</button>
        <button type="button" @click=${resetAll}>Reset all</button>
      </div>
      <p>Found: ${shown.length}</p>
      <p>Changed: ${changedCount}</p>
      <ul role="list" aria-label="Parts" class="parts">
        ${shown.map((item) => this.row(item))}
      </ul>
    `;
  }
}

PriceList.define("price-list");
