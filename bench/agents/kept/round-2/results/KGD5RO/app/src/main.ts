import { computed, store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { parts } from "../data/parts";

/** Height of one part in the list, in px. Rows are placed by position, so all have this height. */
const ROW = 48;
/** Extra rows drawn above and below the visible ones, so a fast scroll shows no gap. */
const OVERSCAN = 10;

/** Lowercase names, made once, so that a search does not lowercase 4800 names each time. */
const names = parts.map(p => p.name.toLowerCase());

const s = store({
  query: "",
  group: "All",
  onlyChanged: false,
  percent: "",
  /** Changed prices in cents, by part id. Only parts whose price differs from the data are here. */
  changes: {} as Record<string, number>,
  /** Indexes into `parts` of the parts that are found now, in the order of the data. */
  found: computed((): number[] => {
    const words = s.query.toLowerCase().split(/\s+/).filter(w => w !== "");
    const out: number[] = [];
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      if (s.group !== "All" && p.group !== s.group) continue;
      if (s.onlyChanged && s.changes[p.id] === undefined) continue;
      if (!words.every(w => names[i].includes(w))) continue;
      out.push(i);
    }
    return out;
  }),
  /** Scroll position and height of the visible part of the list, in px. */
  top: 0,
  viewH: 800,
});

type Part = (typeof parts)[number];

/** The price that counts now, in cents. */
function current(p: Part): number {
  const changed = s.changes[p.id];
  return changed === undefined ? p.price : changed;
}

/** Sets the price of a part. The price of the data means no change, so the entry is removed. */
function setPrice(p: Part, cents: number) {
  if (cents === p.price) delete s.changes[p.id];
  else s.changes[p.id] = cents;
}

/** Cents as text, such as `3.20`. */
function fmt(cents: number): string {
  return (cents / 100).toFixed(2);
}

/** A price typed by the owner, such as `3.20` or `$3`, in cents. Null if it is not a number above 0. */
function parseDollars(text: string): number | null {
  const t = text.trim().replace(/^\$/, "").trim();
  if (!/^(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const cents = Math.round(Number(t) * 100 + 1e-9);
  return cents > 0 ? cents : null;
}

/** A percent typed by the owner, such as `10` or `-2.5`. Null if it is not a number above -100. */
function parsePercent(text: string): number | null {
  const t = text.trim().replace(/%$/, "").trim();
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const p = Number(t);
  return p > -100 ? p : null;
}

/** Reads a price field: a valid price counts, anything else shows the price from before again. */
function commitPrice(p: Part, input: HTMLInputElement) {
  const cents = parseDollars(input.value);
  if (cents === null) {
    input.value = fmt(current(p));
    return;
  }
  setPrice(p, cents);
  input.value = fmt(cents);
}

/** Changes the price of every part that is found now, by the percent in the field. */
function applyPercent() {
  const percent = parsePercent(s.percent);
  if (percent === null) return;
  for (const i of s.found) {
    const part = parts[i];
    // Rounded to the cent, and never below one cent, so a price stays above 0.
    const next = Math.max(1, Math.round((current(part) * (100 + percent)) / 100 + 1e-7));
    setPrice(part, next);
  }
}

function resetAll() {
  s.changes = {};
}

class HardwarePrices extends JodsElement {
  onconnect() {
    this.measure();
    requestAnimationFrame(() => this.measure());
    window.addEventListener("resize", () => this.measure(), { signal: this.signal });
  }

  /** Takes the height of the visible list from the page. */
  measure() {
    const el = this.querySelector<HTMLElement>("#scroll");
    if (el) s.viewH = el.clientHeight;
  }

  /** For a new search, filter or group: the list starts at the top again. */
  resetScroll() {
    s.top = 0;
    const el = this.querySelector<HTMLElement>("#scroll");
    if (el) el.scrollTop = 0;
  }

  render() {
    const found = s.found;
    const changedCount = Object.keys(s.changes).length;

    // Only the rows near the visible part are in the page.
    const first = Math.max(0, Math.floor(s.top / ROW) - OVERSCAN);
    const last = Math.min(found.length, Math.ceil((s.top + s.viewH) / ROW) + OVERSCAN);

    const rows = [];
    for (let i = first; i < last; i++) {
      const p = parts[found[i]];
      const changed = s.changes[p.id] !== undefined;
      rows.push(html`<li key=${p.id} role="listitem" style=${`top:${i * ROW}px`}>
        <span class="name">${p.name}</span>
        <span class="group">${p.group}</span>
        <span class="price">$<input
          aria-label="Price"
          inputmode="decimal"
          .value=${fmt(current(p))}
          @keydown=${(e) => { if (e.key === "Enter") commitPrice(p, e.target); }}
          @blur=${(e) => commitPrice(p, e.target)}
        /></span>
        ${changed
          ? html`<span class="was">was $${fmt(p.price)}</span>
              <button @click=${() => { delete s.changes[p.id]; }}>Reset</button>`
          : null}
      </li>`);
    }

    return html`
      <div class="controls">
        <label for="search">Search</label>
        <input id="search" type="search" .value=${s.query}
          @input=${(e) => { s.query = e.target.value; this.resetScroll(); }} />

        <label for="group">Group</label>
        <select id="group" .value=${s.group}
          @change=${(e) => { s.group = e.target.value; this.resetScroll(); }}>
          <option>All</option>
          <option>Screws</option>
          <option>Nuts</option>
          <option>Hooks</option>
          <option>Hinges</option>
        </select>

        <label><input type="checkbox" .checked=${s.onlyChanged}
          @change=${(e) => { s.onlyChanged = e.target.checked; this.resetScroll(); }} /> Only changed</label>
      </div>

      <div class="controls">
        <label for="percent">Percent</label>
        <input id="percent" inputmode="decimal" .value=${s.percent}
          @input=${(e) => { s.percent = e.target.value; }} />
        <button @click=${applyPercent}>Change prices</button>
        <button @click=${resetAll}>Reset all</button>
      </div>

      <p>Found: ${found.length}</p>
      <p>Changed: ${changedCount}</p>

      <div id="scroll" @scroll=${(e) => {
        // A field being typed in is left first, so a redraw does not wipe the typed text.
        const a = document.activeElement;
        if (a instanceof HTMLInputElement && a.getAttribute("aria-label") === "Price") a.blur();
        s.top = e.target.scrollTop;
        s.viewH = e.target.clientHeight;
      }}>
        <ul role="list" aria-label="Parts" style=${`height:${found.length * ROW}px`}>
          ${rows}
        </ul>
      </div>
    `;
  }
}
HardwarePrices.define("hardware-prices");

document.querySelector("#app")!.innerHTML = "<hardware-prices></hardware-prices>";
