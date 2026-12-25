import { computed, store } from "jods";
import { batch } from "jods/batch";
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { parts as catalog } from "../data/parts";

type Row = {
  id: string;
  name: string;
  group: string;
  /** Lower-case name, for the search. */
  search: string;
  /** In cents. */
  price: number;
  /** In cents, the price from the data. */
  original: number;
};

const GROUPS = ["All", "Screws", "Nuts", "Hooks", "Hinges"];

const shop = store({
  parts: catalog.map((p): Row => ({
    id: p.id,
    name: p.name,
    group: p.group,
    search: p.name.toLowerCase(),
    price: p.price,
    original: p.price,
  })),
  q: "",
  group: "All",
  onlyChanged: false,
  percent: "",
  found: computed((): Row[] => {
    const words = shop.q.toLowerCase().split(/\s+/).filter(Boolean);
    return shop.parts.filter(
      p =>
        (shop.group === "All" || p.group === shop.group) &&
        (!shop.onlyChanged || p.price !== p.original) &&
        words.every(w => p.search.includes(w))
    );
  }),
  changedCount: computed((): number => shop.parts.filter(p => p.price !== p.original).length),
});

/** "3.20" -> 320. Null if it is not a number above 0. */
function parsePrice(text: string): number | null {
  const s = text.trim();
  if (!/^(\d+\.?\d*|\.\d+)$/.test(s)) return null;
  const cents = Math.round(Number(s + "e2"));
  return cents > 0 ? cents : null;
}

/** 320 -> "3.20" */
function fmt(cents: number): string {
  return (cents / 100).toFixed(2);
}

function commit(input: HTMLInputElement, part: Row) {
  const cents = parsePrice(input.value);
  if (cents !== null) part.price = cents;
  input.value = fmt(part.price);
}

function toTop() {
  document.querySelector<HTMLElement>(".parts")!.scrollTop = 0;
}

function changePrices() {
  const text = shop.percent.trim();
  const percent = Number(text);
  if (text === "" || !Number.isFinite(percent)) return;
  const targets = [...shop.found];
  batch(shop, () => {
    for (const part of targets) {
      // Prices stay above zero: the lowest is one cent.
      part.price = Math.max(1, Math.round((part.price * (100 + percent)) / 100));
    }
  });
}

function resetAll() {
  batch(shop, () => {
    for (const part of shop.parts) {
      if (part.price !== part.original) part.price = part.original;
    }
  });
}

class PartRow extends JodsElement {
  static props = { part: null as Row | null };

  render({ part }: typeof PartRow.props) {
    if (!part) return null;
    const changed = part.price !== part.original;
    return html`
      <span class="name">${part.name}</span>
      <span class="group">${part.group}</span>
      <label>Price <input
          aria-label="Price"
          class="price"
          inputmode="decimal"
          .value=${fmt(part.price)}
          @keydown=${(e) => { if (e.key === "Enter") commit(e.target, part); }}
          @change=${(e) => commit(e.target, part)}
        /></label>
      ${changed
        ? html`<span class="was">was $${fmt(part.original)}</span>
            <button @click=${() => { part.price = part.original; }}>Reset</button>`
        : null}
    `;
  }
}

class PartList extends JodsElement {
  render() {
    return html`<ul role="list" aria-label="Parts" class="parts">
      ${shop.found.map(
        part => html`<li key=${part.id}><part-row .part=${part}></part-row></li>`
      )}
    </ul>`;
  }
}

class ShopApp extends JodsElement {
  render() {
    return html`
      <h1>Prices of a hardware store</h1>
      <div class="filters">
        <label>Search <input
            type="search"
            aria-label="Search"
            .value=${shop.q}
            @input=${(e) => { shop.q = e.target.value; toTop(); }}
          /></label>
        <label>Group <select
            aria-label="Group"
            @change=${(e) => { shop.group = e.target.value; toTop(); }}
          >${GROUPS.map(g => html`<option value=${g} .selected=${g === shop.group}>${g}</option>`)}</select></label>
        <label><input
            type="checkbox"
            aria-label="Only changed"
            .checked=${shop.onlyChanged}
            @change=${(e) => { shop.onlyChanged = e.target.checked; toTop(); }}
          /> Only changed</label>
      </div>
      <div class="status">
        <p>Found: ${shop.found.length}</p>
        <p>Changed: ${shop.changedCount}</p>
      </div>
      <div class="actions">
        <label>Percent <input
            type="text"
            inputmode="decimal"
            aria-label="Percent"
            .value=${shop.percent}
            @input=${(e) => { shop.percent = e.target.value; }}
          /></label>
        <button @click=${changePrices}>Change prices</button>
        <button @click=${resetAll}>Reset all</button>
      </div>
      <part-list></part-list>
    `;
  }
}

PartRow.define("part-row");
PartList.define("part-list");
ShopApp.define("shop-app");

document.querySelector("#app")!.innerHTML = "<shop-app></shop-app>";
