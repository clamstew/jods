import { computed, store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { parts } from "../data/parts";

// All rows are in the page. The browser skips the work for those that are not on the screen.
document.head.append(
  Object.assign(document.createElement("style"), {
    textContent: `
      header { position: sticky; top: 0; background: white; z-index: 1; }
      li { content-visibility: auto; contain-intrinsic-height: 2rem; height: 2rem; }
    `,
  })
);

type Row = { id: string; name: string; group: string; before: number; price: number };

const shop = store({ rows: parts.map(({ price, ...part }): Row => ({ ...part, before: price, price })) });
const filter = store({ search: "", group: "All", onlyChanged: false });
const percent = store({ text: "" });

const groups = ["All", ...new Set(parts.map(({ group }) => group))];
const texts = new Map(parts.map(({ id, name }) => [id, name.toLowerCase()]));
const dollars = (cents: number) => (cents / 100).toFixed(2);
const isChanged = (row: Row) => row.price !== row.before;

const changed = computed(() => shop.rows.filter(isChanged).length);
const found = computed(() => {
  const words = filter.search.toLowerCase().split(" ").filter(Boolean);
  return shop.rows.filter(
    (row) =>
      (filter.group === "All" || row.group === filter.group) &&
      (!filter.onlyChanged || isChanged(row)) &&
      words.every((word) => texts.get(row.id)!.includes(word))
  );
});

function changeFound() {
  const factor = 1 + Number(percent.text) / 100;
  if (!percent.text.trim() || !(factor > 0)) return;
  for (const row of found()) row.price = Math.round(row.price * factor);
}
function resetAll() {
  for (const row of shop.rows) row.price = row.before;
}

const value = (event: Event) => (event.target as HTMLInputElement).value;

class PartRow extends JodsElement {
  static props = { row: null as Row | null };
  state = store({ draft: null as string | null });

  take(row: Row) {
    const { draft } = this.state;
    if (draft === null) return;
    const cents = Math.round(Number(draft) * 100);
    if (draft.trim() && cents > 0) row.price = cents;
    this.state.draft = null;
  }

  render({ row }: typeof PartRow.props) {
    if (!row) return null;
    return html`
      ${row.name} <small>${row.group}</small>
      <input
        aria-label="Price"
        .value=${this.state.draft ?? dollars(row.price)}
        @input=${(event: Event) => (this.state.draft = value(event))}
        @blur=${() => this.take(row)}
        @keydown=${(event: KeyboardEvent) => event.key === "Enter" && this.take(row)}
      />
      ${isChanged(row) &&
      html`<em>was $${dollars(row.before)}</em>
        <button @click=${() => (row.price = row.before)}>Reset</button>`}
    `;
  }
}
PartRow.define("part-row");

class PriceList extends JodsElement {
  render() {
    const rows = found();
    return html`<ul aria-label="Parts">
      ${rows.map((row) => html`<li key=${row.id}><part-row .row=${row}></part-row></li>`)}
    </ul>`;
  }
}
PriceList.define("price-list");

class PriceTools extends JodsElement {
  search(change: () => void) {
    change();
    scrollTo(0, 0);
  }

  render() {
    return html`
      <header>
        <label>
          Search
          <input
            type="search"
            .value=${filter.search}
            @input=${(event: Event) => this.search(() => (filter.search = value(event)))}
          />
        </label>
        <label>
          Group
          <select @change=${(event: Event) => this.search(() => (filter.group = value(event)))}>
            ${groups.map((group) => html`<option>${group}</option>`)}
          </select>
        </label>
        <label>
          <input
            type="checkbox"
            .checked=${filter.onlyChanged}
            @change=${() => this.search(() => (filter.onlyChanged = !filter.onlyChanged))}
          />
          Only changed
        </label>
        <label>
          Percent
          <input .value=${percent.text} @input=${(event: Event) => (percent.text = value(event))} />
        </label>
        <button @click=${changeFound}>Change prices</button>
        <button @click=${resetAll}>Reset all</button>
        <p>Found: ${found().length}</p>
        <p>Changed: ${changed()}</p>
      </header>
    `;
  }
}
PriceTools.define("price-tools");

document.querySelector("#app")!.append(
  document.createElement("price-tools"),
  document.createElement("price-list")
);
