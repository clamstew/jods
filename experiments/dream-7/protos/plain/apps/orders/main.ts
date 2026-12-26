import { bind, html, show } from "plain";

type Product = { id: string; name: string; price: number; stock: number };
type Line = { id: string; name: string; price: number; quantity: number };

const search = { text: "", results: null as Product[] | null, running: false, failed: false };
const stock: Record<string, number> = {};
const order = { lines: [] as Line[], email: "", note: "" };
const sending = { busy: false, error: "", number: "" };

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, options);
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.error ?? "The server has a problem. Please try again.");
  }
  return response.json();
}

let controller = new AbortController();

function find() {
  controller.abort();
  controller = new AbortController();
  const { signal } = controller;
  const q = search.text.trim();
  Object.assign(search, { running: q !== "", failed: false });
  if (!q) search.results = null;
  else setTimeout(() => load(q, signal), 200);
}

async function load(q: string, signal: AbortSignal) {
  if (signal.aborted) return;
  try {
    const found = await request<Product[]>(`/api/products?q=${encodeURIComponent(q)}`, { signal });
    if (signal.aborted) return;
    search.results = found;
    for (const product of found) stock[product.id] = product.stock;
  } catch {
    if (signal.aborted) return;
    search.results = null;
    search.failed = true;
  }
  search.running = false;
}

setInterval(async () => {
  try {
    Object.assign(stock, await request("/api/stock"));
  } catch {
    // Keep the last numbers and ask again next time.
  }
}, 5000);

const total = () => order.lines.reduce((sum, line) => sum + line.price * line.quantity, 0);
const canSend = () =>
  !sending.busy &&
  order.email.trim() !== "" &&
  order.lines.length > 0 &&
  order.lines.every((line) => line.quantity > 0);

function addToBasket({ id, name, price }: Product) {
  const line = order.lines.find((line) => line.id === id);
  if (line) line.quantity++;
  else order.lines.push({ id, name, price, quantity: 1 });
}

const removeLine = (line: Line) => order.lines.splice(order.lines.indexOf(line), 1);

async function sendOrder() {
  if (!canSend()) return;
  Object.assign(sending, { busy: true, error: "", number: "" });
  try {
    const { number } = await request<{ number: string }>("/api/orders", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: order.email.trim(),
        note: order.note,
        lines: order.lines.map(({ id, quantity }) => ({ id, quantity })),
      }),
    });
    sending.number = number;
    Object.assign(order, { lines: [], email: "", note: "" });
  } catch (error) {
    sending.error = (error as Error).message;
  }
  sending.busy = false;
}

const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;

const result = (product: Product) => html`
  <li key=${product.id} data-testid="result">
    <span data-testid="result-name">${product.name}</span>
    <span data-testid="result-price">${money(product.price)}</span>
    <span data-testid="result-stock">${stock[product.id]} in stock</span>
    <button data-testid="add-to-basket" @click=${() => addToBasket(product)}>Add</button>
  </li>
`;

const products = () => html`
  <h2>Products</h2>
  <input
    type="search"
    aria-label="Search"
    data-testid="search"
    value=${bind(search, "text")}
    @input=${find}
  />
  ${search.running && html`<p data-testid="searching">Searching…</p>`}
  ${search.failed &&
  html`<p data-testid="search-error">
    The search failed.
    <button data-testid="retry" @click=${find}>Try again</button>
  </p>`}
  ${search.results?.length === 0 && html`<p data-testid="no-results">Nothing found</p>`}
  <ul>
    ${search.results?.map(result)}
  </ul>
`;

const basketLine = (line: Line) => html`
  <li key=${line.id} data-testid="line">
    <span data-testid="line-name">${line.name}</span>
    <input
      type="number"
      min="1"
      aria-label="Quantity"
      data-testid="quantity"
      value=${line.quantity}
      @input=${(event) => (line.quantity = Math.max(0, Math.floor(event.target.value)))}
    />
    <button type="button" data-testid="line-remove" @click=${() => removeLine(line)}>Remove</button>
    ${line.quantity > stock[line.id] &&
    html`<strong data-testid="line-warning">Only ${stock[line.id]} in stock</strong>`}
  </li>
`;

const orderForm = () => html`
  <h2>Order</h2>
  <form @submit=${sendOrder}>
    <ul>
      ${order.lines.map(basketLine)}
    </ul>
    <p>Total: <span data-testid="total">${money(total())}</span></p>
    <input type="email" aria-label="Email" data-testid="email" value=${bind(order, "email")} />
    <textarea aria-label="Note" data-testid="note" value=${bind(order, "note")}></textarea>
    <button data-testid="send" disabled=${!canSend()}>Send order</button>
    ${sending.error && html`<p data-testid="order-error">${sending.error}</p>`}
    ${sending.number &&
    html`<p>Order <b data-testid="order-number">${sending.number}</b> is sent</p>`}
  </form>
`;

const app = () => html`<h1>Tea shop</h1>${products()}${orderForm()}`;

show("#app", app);
