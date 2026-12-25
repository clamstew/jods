import { computed, store } from "jods";
import { batch } from "jods/batch";
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { parts } from "../data/parts";

// Prices are in cents, as in the data.
type Row = {
  id: string;
  name: string;
  group: string;
  lower: string; // name in small letters, for the search
  original: number; // price from the data
  price: number; // price now
};

const shop = store({
  rows: parts.map((p): Row => ({
    id: p.id,
    name: p.name,
    group: p.group,
    lower: p.name.toLowerCase(),
    original: p.price,
    price: p.price,
  })),
  search: "",
  group: "All",
  onlyChanged: false,
  percent: "",
  found: computed((): Row[] => {
    const words = shop.search.toLowerCase().split(/\s+/).filter(w => w !== "");
    const group = shop.group;
    const onlyChanged = shop.onlyChanged;
    return shop.rows.filter(
      r =>
        (group === "All" || r.group === group) &&
        (!onlyChanged || r.price !== r.original) &&
        words.every(w => r.lower.includes(w))
    );
  }),
  changedCount: computed((): number => shop.rows.filter(r => r.price !== r.original).length),
});

function money(cents: number): string {
  return (cents / 100).toFixed(2);
}

/** Returns the price in cents, or null if the text is not a number above 0. */
function parseDollars(text: string): number | null {
  const t = text.trim();
  if (!/^(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const cents = Math.round(Number(t) * 100);
  return cents > 0 ? cents : null;
}

/** Sets the price from the field. A bad value shows the old price again. */
function commitPrice(r: Row, input: HTMLInputElement) {
  const cents = parseDollars(input.value);
  if (cents !== null) r.price = cents;
  input.value = money(r.price);
}

/** The list starts at the top again after a search or filter change. */
function listToTop() {
  const list = document.querySelector<HTMLElement>("#parts");
  if (list) list.scrollTop = 0;
}

function changePrices() {
  const t = shop.percent.trim();
  if (!/^[+-]?\d+(\.\d+)?$/.test(t)) return;
  const percent = Number(t);
  // A copy, so that a price change does not change which parts are found.
  const targets = [...shop.found];
  batch(shop, () => {
    for (const r of targets) {
      const next = Math.round((r.price * (100 + percent)) / 100);
      if (next > 0) r.price = next;
    }
  });
}

function resetAll() {
  batch(shop, () => {
    for (const r of shop.rows) {
      if (r.price !== r.original) r.price = r.original;
    }
  });
}

class PartsApp extends JodsElement {
  render() {
    return html`
      <h1>Prices of a hardware store</h1>

      <div class="tools">
        <label for="search">Search</label>
        <input id="search" type="text" .value=${shop.search}
          @input=${(e: Event) => {
            shop.search = (e.target as HTMLInputElement).value;
            listToTop();
          }} />

        <label for="group">Group</label>
        <select id="group" .value=${shop.group}
          @change=${(e: Event) => {
            shop.group = (e.target as HTMLSelectElement).value;
            listToTop();
          }}>
          <option>All</option>
          <option>Screws</option>
          <option>Nuts</option>
          <option>Hooks</option>
          <option>Hinges</option>
        </select>

        <label><input type="checkbox" .checked=${shop.onlyChanged}
          @change=${(e: Event) => {
            shop.onlyChanged = (e.target as HTMLInputElement).checked;
            listToTop();
          }} /> Only changed</label>
      </div>

      <div class="tools">
        <label for="percent">Percent</label>
        <input id="percent" type="text" inputmode="decimal"
          @input=${(e: Event) => {
            shop.percent = (e.target as HTMLInputElement).value;
          }} />
        <button @click=${changePrices}>Change prices</button>
        <button @click=${resetAll}>Reset all</button>
      </div>

      <p>Found: ${shop.found.length}</p>
      <p>Changed: ${shop.changedCount}</p>

      <ul id="parts" role="list" aria-label="Parts">
        ${shop.found.map(
          r => html`<li key=${r.id} role="listitem">
            <span class="name">${r.name}</span>
            <span class="group">${r.group}</span>
            <input aria-label="Price" inputmode="decimal" .value=${money(r.price)}
              @keydown=${(e: KeyboardEvent) => {
                if (e.key === "Enter") commitPrice(r, e.target as HTMLInputElement);
              }}
              @blur=${(e: FocusEvent) => commitPrice(r, e.target as HTMLInputElement)} />
            ${r.price !== r.original
              ? html`<span class="was">was $${money(r.original)}</span>
                  <button @click=${() => { r.price = r.original; }}>Reset</button>`
              : null}
          </li>`
        )}
      </ul>
    `;
  }
}

PartsApp.define("parts-app");
document.querySelector("#app")!.innerHTML = "<parts-app></parts-app>";
