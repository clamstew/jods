import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

type Product = { id: string; name: string; price: number; stock: number };
type Line = { id: string; name: string; price: number; stock: number; quantity: number; text: string };

const app = store({
  // Search
  text: "", // what is in the search field
  searchStatus: "idle" as "idle" | "searching" | "done" | "error",
  results: [] as Product[], // always for the text in the field
  // Stock, by product id, from the regular polls
  stock: {} as Record<string, number>,
  // Basket and order
  basket: [] as Line[],
  email: "",
  note: "",
  sending: false,
  orderError: "",
  orderNumber: "",
});

// Things that are not shown and need no render: timers and requests.
let debounce: number | undefined;
let searchId = 0; // changes with every input and every search start; older answers are dropped
let abort: AbortController | undefined;

function money(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

async function answerJson(response: Response): Promise<any> {
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error ?? `Error ${response.status}`);
  return data;
}

// Search

function cancelSearch() {
  searchId++;
  abort?.abort();
  abort = undefined;
}

async function fetchAllPages(query: string, signal: AbortSignal): Promise<Product[]> {
  const all: Product[] = [];
  for (let page = 1; page <= 50; page++) {
    const url = `/api/products?q=${encodeURIComponent(query)}&page=${page}`;
    const data = await answerJson(await fetch(url, { signal }));
    if (!Array.isArray(data)) throw new Error("Bad answer");
    all.push(...data);
    if (data.length < 20) break; // a short page is the last one
  }
  return all;
}

async function runSearch() {
  const query = app.text.trim();
  if (query === "") return;
  cancelSearch();
  const id = searchId;
  const controller = new AbortController();
  abort = controller;
  app.searchStatus = "searching";
  app.results = [];
  try {
    const found = await fetchAllPages(query, controller.signal);
    if (id !== searchId) return; // the text changed meanwhile
    app.results = found;
    app.searchStatus = "done";
  } catch {
    if (id !== searchId) return;
    app.searchStatus = "error";
  }
}

function typed(value: string) {
  app.text = value;
  cancelSearch();
  clearTimeout(debounce);
  app.results = [];
  if (value.trim() === "") {
    app.searchStatus = "idle";
    return;
  }
  app.searchStatus = "searching";
  debounce = window.setTimeout(runSearch, 500);
}

// Stock

function stockOf(product: Product): number {
  return app.stock[product.id] ?? product.stock;
}

function lineStock(line: Line): number {
  return app.stock[line.id] ?? line.stock;
}

async function pollStock() {
  try {
    const data = await answerJson(await fetch("/api/stock"));
    if (typeof data === "object" && data !== null && !Array.isArray(data)) app.stock = data;
  } catch {
    // Keep the last numbers.
  }
  window.setTimeout(pollStock, 5000); // only after the answer, so requests never overlap
}

// Basket

function addToBasket(product: Product) {
  const index = app.basket.findIndex((line) => line.id === product.id);
  if (index >= 0) {
    app.basket[index].quantity += 1;
    app.basket[index].text = String(app.basket[index].quantity);
    return;
  }
  app.basket.push({
    id: product.id,
    name: product.name,
    price: product.price,
    stock: product.stock,
    quantity: 1,
    text: "1",
  });
}

function parseQuantity(raw: string): number | null {
  const s = raw.trim();
  if (!/^\d+$/.test(s)) return null;
  const n = Number(s);
  return n >= 1 ? n : null;
}

function typeQuantity(line: Line, raw: string) {
  line.text = raw; // what is typed is kept as it is
  const n = parseQuantity(raw);
  if (n !== null) line.quantity = n; // the last valid quantity is the one used
}

function removeLine(id: string) {
  app.basket = app.basket.filter((line) => line.id !== id);
}

function totalCents(): number {
  return app.basket.reduce((sum, line) => sum + line.price * line.quantity, 0);
}

// Order

function canSend(): boolean {
  return app.basket.length > 0 && app.email.trim() !== "" && !app.sending;
}

async function send() {
  if (!canSend()) return;
  app.sending = true;
  app.orderError = "";
  app.orderNumber = "";
  const body = {
    email: app.email.trim(),
    note: app.note,
    lines: app.basket.map((line) => ({ id: line.id, quantity: line.quantity })),
  };
  try {
    const response = await fetch("/api/orders", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await response.json().catch(() => null);
    if (response.ok && typeof data?.number === "string") {
      app.orderNumber = data.number;
      app.basket = [];
      app.email = "";
      app.note = "";
    } else {
      app.orderError =
        typeof data?.error === "string" && data.error ? data.error : "The order could not be sent. Try again.";
    }
  } catch {
    app.orderError = "The order could not be sent. Check the connection and try again.";
  } finally {
    app.sending = false;
  }
}

// Page

function resultsView() {
  if (app.searchStatus === "searching") return html`<p data-testid="searching">Searching…</p>`;
  if (app.searchStatus === "error") {
    return html`<p data-testid="search-error">
      The search failed. <button data-testid="retry" @click=${() => runSearch()}>Try again</button>
    </p>`;
  }
  if (app.results.length === 0) return html`<p data-testid="no-results">Nothing found.</p>`;
  return html`<ul>
    ${app.results.map(
      (product) => html`<li key=${product.id} data-testid="result">
        <span data-testid="result-name">${product.name}</span>
        <span data-testid="result-price">${money(product.price)}</span>
        <span data-testid="result-stock">${`${stockOf(product)} in stock`}</span>
        <button data-testid="add-to-basket" ?disabled=${app.sending} @click=${() => addToBasket(product)}>
          Add to basket
        </button>
      </li>`
    )}
  </ul>`;
}

class OrderApp extends JodsElement {
  render() {
    return html`
      <h1>Tea shop orders</h1>
      <label>Search <input data-testid="search" .value=${app.text} @input=${(e) => typed(e.target.value)} /></label>
      ${app.text.trim() === "" ? null : resultsView()}

      <h2>Basket</h2>
      <ul>
        ${app.basket.map(
          (line) => html`<li key=${line.id} data-testid="line">
            <span data-testid="line-name">${line.name}</span>
            <input
              data-testid="quantity"
              type="number"
              min="1"
              step="1"
              .value=${line.text}
              ?disabled=${app.sending}
              @input=${(e) => typeQuantity(line, e.target.value)}
              @change=${() => (line.text = String(line.quantity))}
            />
            ${line.quantity > lineStock(line)
              ? html`<span data-testid="line-warning">Only ${`${lineStock(line)} in stock`}</span>`
              : null}
            <button data-testid="line-remove" ?disabled=${app.sending} @click=${() => removeLine(line.id)}>
              Remove
            </button>
          </li>`
        )}
      </ul>
      <p>Total <span data-testid="total">${money(totalCents())}</span></p>

      <label>Email <input data-testid="email" .value=${app.email} ?disabled=${app.sending} @input=${(e) => (app.email = e.target.value)} /></label>
      <label>Note <textarea data-testid="note" .value=${app.note} ?disabled=${app.sending} @input=${(e) => (app.note = e.target.value)}></textarea></label>
      <button data-testid="send" ?disabled=${!canSend()} @click=${send}>Send order</button>
      ${app.orderError ? html`<p data-testid="order-error">${app.orderError}</p>` : null}
      ${app.orderNumber ? html`<p data-testid="order-number">${app.orderNumber}</p>` : null}
    `;
  }
}
OrderApp.define("order-app");

document.querySelector("#app")!.append(document.createElement("order-app"));
pollStock();
