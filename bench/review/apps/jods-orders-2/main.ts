import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

type Product = { id: string; name: string; price: number; stock: number };
type Line = { id: string; name: string; price: number; quantity: number; stock: number };

const PAGE_SIZE = 20;
const MAX_PAGES = 50;
const SEARCH_DELAY = 300;
const STOCK_EVERY = 5000;

// ---------- state ----------

const search = store({
  text: "",
  status: "idle" as "idle" | "loading" | "done" | "error",
  items: [] as Product[],
  error: "",
});

const stocks = store({ byId: {} as Record<string, number> });

const basket = store({ lines: [] as Line[] });

const order = store({
  email: "",
  note: "",
  sending: false,
  error: "",
  number: "",
});

// ---------- helpers ----------

function money(cents: number): string {
  return `$${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
}

function stockOf(product: Product): number {
  return stocks.byId[product.id] ?? product.stock;
}

function lineStock(line: Line): number {
  return stocks.byId[line.id] ?? line.stock;
}

function toProduct(raw: any): Product {
  return {
    id: String(raw.id),
    name: String(raw.name),
    price: Number(raw.price),
    stock: Number(raw.stock),
  };
}

async function errorText(response: Response, fallback: string): Promise<string> {
  try {
    const body = await response.json();
    if (body && typeof body.error === "string" && body.error) return body.error;
  } catch {
    // no JSON body
  }
  return fallback;
}

// ---------- search ----------

let searchTimer = 0;
let searchCall = 0;
let searchAbort: AbortController | null = null;

// Forget the current search: stop the timer and any request still running.
function cancelSearch() {
  clearTimeout(searchTimer);
  searchAbort?.abort();
  searchAbort = null;
  searchCall++;
  search.status = "idle";
  search.items = [];
  search.error = "";
}

// Called on every key. The results of the old text disappear at once.
function typeSearch(text: string) {
  search.text = text;
  cancelSearch();
  if (text.trim() !== "") {
    searchTimer = window.setTimeout(runSearch, SEARCH_DELAY);
  }
}

async function fetchAllProducts(q: string, signal: AbortSignal): Promise<Product[]> {
  const found = new Map<string, Product>();
  for (let page = 1; page <= MAX_PAGES; page++) {
    const url = `/api/products?q=${encodeURIComponent(q)}&page=${page}`;
    const response = await fetch(url, { signal });
    if (!response.ok) throw new Error("The search failed.");
    const data: unknown = await response.json();
    if (!Array.isArray(data)) throw new Error("The search failed.");
    for (const raw of data) {
      const product = toProduct(raw);
      found.set(product.id, product);
    }
    if (data.length < PAGE_SIZE) break;
  }
  return [...found.values()];
}

async function runSearch() {
  const q = search.text.trim();
  cancelSearch();
  if (q === "") return;

  const call = searchCall;
  const controller = new AbortController();
  searchAbort = controller;
  search.status = "loading";

  try {
    const items = await fetchAllProducts(q, controller.signal);
    if (call !== searchCall) return;
    search.items = items;
    search.status = "done";
  } catch {
    if (call !== searchCall) return;
    search.error = "The search failed.";
    search.status = "error";
  }
}

// ---------- stock ----------

let stockRun = 0;
let stockTimer = 0;

function startStock() {
  const run = ++stockRun;
  pollStock(run);
}

function stopStock() {
  stockRun++;
  clearTimeout(stockTimer);
}

async function pollStock(run: number) {
  try {
    const response = await fetch("/api/stock", { signal: AbortSignal.timeout(STOCK_EVERY) });
    if (!response.ok) throw new Error("stock");
    const data = await response.json();
    if (run === stockRun && data && typeof data === "object") {
      stocks.byId = Object.fromEntries(
        Object.entries(data).filter(([, n]) => typeof n === "number")
      ) as Record<string, number>;
    }
  } catch {
    // keep the numbers we already have
  }
  if (run === stockRun) {
    stockTimer = window.setTimeout(() => pollStock(run), STOCK_EVERY);
  }
}

// ---------- basket ----------

function addToBasket(product: Product) {
  const line = basket.lines.find((l) => l.id === product.id);
  if (line) {
    line.quantity++;
  } else {
    basket.lines.push({
      id: product.id,
      name: product.name,
      price: product.price,
      quantity: 1,
      stock: stockOf(product),
    });
  }
}

function removeLine(id: string) {
  basket.lines = basket.lines.filter((l) => l.id !== id);
}

// Keeps the value only when it is a whole number of at least 1.
function setQuantity(line: Line, input: HTMLInputElement) {
  const n = Number(input.value);
  if (Number.isInteger(n) && n >= 1) line.quantity = n;
}

function fixQuantity(line: Line, input: HTMLInputElement) {
  setQuantity(line, input);
  input.value = String(line.quantity);
}

function basketTotal(): number {
  return basket.lines.reduce((sum, l) => sum + l.price * l.quantity, 0);
}

// ---------- order ----------

function canSend(): boolean {
  return basket.lines.length > 0 && order.email.trim() !== "" && !order.sending;
}

async function sendOrder() {
  if (!canSend()) return;
  order.sending = true;
  order.error = "";

  const body = {
    email: order.email.trim(),
    note: order.note,
    lines: basket.lines.map((l) => ({ id: l.id, quantity: l.quantity })),
  };

  try {
    const response = await fetch("/api/orders", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    if (response.ok) {
      const data = await response.json().catch(() => ({}));
      order.number = data?.number ? String(data.number) : "";
      basket.lines = [];
      order.email = "";
      order.note = "";
    } else {
      order.error = await errorText(response, "The order could not be sent. Try again.");
    }
  } catch {
    order.error = "The order could not be sent. Try again.";
  } finally {
    order.sending = false;
  }
}

// ---------- page ----------

class TeaShop extends JodsElement {
  onconnect() {
    startStock();
  }

  ondisconnect() {
    stopStock();
  }

  render() {
    const busy = order.sending;
    return html`
      <h1>Tea shop orders</h1>

      <section>
        <h2>Search</h2>
        <input
          data-testid="search"
          placeholder="Search products"
          .value=${search.text}
          @input=${(event) => typeSearch(event.target.value)}
        />

        ${search.status === "loading" ? html`<p data-testid="searching">Searching…</p>` : null}
        ${search.status === "error"
          ? html`<p data-testid="search-error">
              ${search.error} <button data-testid="retry" @click=${() => runSearch()}>Try again</button>
            </p>`
          : null}
        ${search.status === "done" && search.items.length === 0
          ? html`<p data-testid="no-results">No products found.</p>`
          : null}
        ${search.status === "done" && search.items.length > 0
          ? html`<ul>
              ${search.items.map(
                (p) => html`<li key=${p.id} data-testid="result">
                  <span data-testid="result-name">${p.name}</span>
                  <span data-testid="result-price">${money(p.price)}</span>
                  <span data-testid="result-stock">${`${stockOf(p)} in stock`}</span>
                  <button data-testid="add-to-basket" ?disabled=${busy} @click=${() => addToBasket(p)}>
                    Add to basket
                  </button>
                </li>`
              )}
            </ul>`
          : null}
      </section>

      <section>
        <h2>Basket</h2>
        ${basket.lines.length === 0 ? html`<p>The basket is empty.</p>` : null}
        <ul>
          ${basket.lines.map(
            (line) => html`<li key=${line.id} data-testid="line">
              <span data-testid="line-name">${line.name}</span>
              <input
                data-testid="quantity"
                type="number"
                min="1"
                step="1"
                .value=${line.quantity}
                ?disabled=${busy}
                @input=${(event) => setQuantity(line, event.target)}
                @change=${(event) => fixQuantity(line, event.target)}
              />
              ${line.quantity > lineStock(line)
                ? html`<span data-testid="line-warning">Only ${`${lineStock(line)} in stock`}</span>`
                : null}
              <button data-testid="line-remove" ?disabled=${busy} @click=${() => removeLine(line.id)}>
                Remove
              </button>
            </li>`
          )}
        </ul>
        <p>Total <span data-testid="total">${money(basketTotal())}</span></p>
      </section>

      <section>
        <h2>Send the order</h2>
        <input
          data-testid="email"
          type="email"
          placeholder="Email"
          .value=${order.email}
          ?disabled=${busy}
          @input=${(event) => (order.email = event.target.value)}
        />
        <textarea
          data-testid="note"
          placeholder="Note"
          .value=${order.note}
          ?disabled=${busy}
          @input=${(event) => (order.note = event.target.value)}
        ></textarea>
        <button data-testid="send" ?disabled=${!canSend()} @click=${() => sendOrder()}>
          Send order
        </button>
        ${order.error ? html`<p data-testid="order-error">${order.error}</p>` : null}
        ${order.number
          ? html`<p>Order <span data-testid="order-number">${order.number}</span> was taken.</p>`
          : null}
      </section>
    `;
  }
}
TeaShop.define("tea-shop");

document.querySelector("#app")!.append(document.createElement("tea-shop"));
