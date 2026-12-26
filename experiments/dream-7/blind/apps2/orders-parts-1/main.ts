import { bind, html, mount, store } from "jods/web";

interface Product {
  id: string;
  name: string;
  price: number; // cents
  stock: number;
}

interface Line {
  id: string;
  name: string;
  price: number; // cents
  quantity: number | null; // null while the field is empty
}

type Status = "idle" | "searching" | "done" | "error";

const PAGE_SIZE = 20;
const MAX_PAGES = 50;
const SEARCH_DELAY_MS = 300; // the page must search within half a second of the last key
const STOCK_EVERY_MS = 5000;
const GENERIC_ORDER_ERROR = "The order could not be sent. Please try again.";

// What is typed in the search field. Not saved, no undo.
const search = store({ text: "", status: "idle" as Status, results: [] as Product[] });
// The numbers in stock, by product id, from the server.
const stock = store({ byId: {} as Record<string, number | undefined> });
// The basket.
const basket = store({ lines: [] as Line[] });
// The order being typed and sent.
const order = store({ email: "", note: "", sending: false, error: "", number: "" });

let searchId = 0;
let timer: number | undefined;
let current: AbortController | undefined;

function money(cents: number): string {
  return "$" + (cents / 100).toFixed(2);
}

function qty(line: Line): number {
  const q = line.quantity;
  return q !== null && Number.isInteger(q) && q > 0 ? q : 0;
}

function stockOf(id: string, fallback: number): number {
  return stock.byId[id] ?? fallback;
}

// Fetches every page of the search for this text.
async function loadAll(q: string, signal: AbortSignal): Promise<Product[]> {
  const found: Product[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const res = await fetch(`/api/products?q=${encodeURIComponent(q)}&page=${page}`, { signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const part = (await res.json()) as Product[];
    found.push(...part);
    if (part.length < PAGE_SIZE) break;
  }
  return found;
}

async function runSearch(): Promise<void> {
  const q = search.text.trim();
  const id = ++searchId;
  current?.abort();
  current = undefined;
  if (!q) {
    search.results = [];
    search.status = "idle";
    return;
  }
  const controller = new AbortController();
  current = controller;
  search.results = [];
  search.status = "searching";
  try {
    const found = await loadAll(q, controller.signal);
    if (id !== searchId) return; // the text changed meanwhile
    search.results = found;
    search.status = "done";
  } catch {
    if (id !== searchId) return;
    search.status = "error";
  } finally {
    if (current === controller) current = undefined;
  }
}

// Runs after every key in the search field. The list shown is cleared at once,
// so it never belongs to older text.
function onType(): void {
  window.clearTimeout(timer);
  searchId++;
  current?.abort();
  current = undefined;
  search.results = [];
  search.status = "idle";
  if (search.text.trim()) timer = window.setTimeout(runSearch, SEARCH_DELAY_MS);
}

async function pollStock(): Promise<void> {
  try {
    const res = await fetch("/api/stock");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    stock.byId = await res.json();
  } catch {
    // Keep the last numbers; ask again below.
  }
  window.setTimeout(pollStock, STOCK_EVERY_MS);
}

function addToBasket(p: Product): void {
  const existing = basket.lines.find((l) => l.id === p.id);
  if (existing) {
    existing.quantity = (existing.quantity ?? 0) + 1;
  } else {
    basket.lines.push({ id: p.id, name: p.name, price: p.price, quantity: 1 });
  }
}

function removeLine(line: Line): void {
  const i = basket.lines.findIndex((l) => l.id === line.id);
  if (i >= 0) basket.lines.splice(i, 1);
}

function total(): number {
  return basket.lines.reduce((sum, l) => sum + l.price * qty(l), 0);
}

async function sendOrder(): Promise<void> {
  if (order.sending || basket.lines.length === 0 || !order.email.trim()) return;
  order.error = "";
  order.number = "";
  if (basket.lines.some((l) => l.quantity === null || !Number.isInteger(l.quantity) || l.quantity < 1)) {
    order.error = "Each quantity must be a whole number, at least 1.";
    return;
  }
  order.sending = true;
  try {
    const res = await fetch("/api/orders", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: order.email.trim(),
        note: order.note,
        lines: basket.lines.map((l) => ({ id: l.id, quantity: l.quantity })),
      }),
    });
    if (res.ok) {
      const data = await res.json().catch(() => null);
      order.number = typeof data?.number === "string" ? data.number : "";
      basket.lines.splice(0);
      order.email = "";
      order.note = "";
    } else {
      const data = await res.json().catch(() => null);
      order.error = typeof data?.error === "string" && data.error ? data.error : GENERIC_ORDER_ERROR;
    }
  } catch {
    order.error = GENERIC_ORDER_ERROR;
  } finally {
    order.sending = false;
  }
}

const resultRow = (p: Product) => html`
  <li key=${p.id} data-testid="result">
    <span data-testid="result-name">${p.name}</span>
    <span data-testid="result-price">${money(p.price)}</span>
    <span data-testid="result-stock">${stockOf(p.id, p.stock)} in stock</span>
    <button data-testid="add-to-basket" type="button" @click=${() => addToBasket(p)}>Add to basket</button>
  </li>
`;

const lineRow = (line: Line) => {
  const inStock = stock.byId[line.id];
  return html`
    <li key=${line.id} data-testid="line">
      <span data-testid="line-name">${line.name}</span>
      <input data-testid="quantity" type="number" min="1" step="1" value=${bind(line, "quantity")} />
      <span>${money(line.price)} each</span>
      <button data-testid="line-remove" type="button" @click=${() => removeLine(line)}>Remove</button>
      ${inStock !== undefined && (line.quantity ?? 0) > inStock
        ? html`<span data-testid="line-warning">Only ${inStock} in stock</span>`
        : null}
    </li>
  `;
};

mount("#app", () => html`
  <h1>Tea shop orders</h1>

  <section>
    <h2>Products</h2>
    <label>Search <input data-testid="search" autocomplete="off" value=${bind(search, "text")} @input=${onType} /></label>
    ${search.status === "searching" ? html`<p data-testid="searching">Searching…</p>` : null}
    ${search.status === "error"
      ? html`<p data-testid="search-error">The search failed.</p>
          <button data-testid="retry" type="button" @click=${runSearch}>Try again</button>`
      : null}
    ${search.status === "done" && search.results.length === 0
      ? html`<p data-testid="no-results">No products found.</p>`
      : null}
    <ul>${search.results.map(resultRow)}</ul>
  </section>

  <section>
    <h2>Basket</h2>
    <ul>${basket.lines.map(lineRow)}</ul>
    <p>Total <span data-testid="total">${money(total())}</span></p>
  </section>

  <section>
    <h2>Send the order</h2>
    <form @submit=${sendOrder}>
      <label>Email <input data-testid="email" autocomplete="email" value=${bind(order, "email")} /></label>
      <label>Note <textarea data-testid="note" value=${bind(order, "note")}></textarea></label>
      <button data-testid="send" ?disabled=${order.sending || basket.lines.length === 0 || !order.email.trim()}>Send order</button>
    </form>
    ${order.error ? html`<p data-testid="order-error" role="alert">${order.error}</p>` : null}
    ${order.number
      ? html`<p>Order taken. Number: <span data-testid="order-number">${order.number}</span></p>`
      : null}
  </section>
`);

void pollStock();
