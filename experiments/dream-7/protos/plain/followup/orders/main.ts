import { bind, html, keep, show } from "plain";

type Product = { id: string; name: string; price: number; stock: number };
const line = { id: "", name: "", price: 0, quantity: 0 };
type Line = typeof line;
const PAGE = 20;

const search = {
  text: "",
  results: null as Product[] | null,
  more: false,
  running: false,
  failed: false,
};
const stock: Record<string, number> = {};
const empty = { lines: [] as Line[], email: "", note: "", code: "", percent: 0 };
const order = { ...empty, lines: [] as Line[] };
keep(order, "order", { like: { lines: [line] } });
const discount = { code: "", failed: false };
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
  Object.assign(search, { running: q !== "", failed: false, more: false });
  if (!q) search.results = null;
  else setTimeout(() => load(q, signal), 200);
}

function findMore() {
  search.running = true;
  load(search.text.trim(), controller.signal, search.results!.length / PAGE + 1);
}

async function load(q: string, signal: AbortSignal, page = 1) {
  if (signal.aborted) return;
  try {
    const url = `/api/products?q=${encodeURIComponent(q)}&page=${page}`;
    const found = await request<Product[]>(url, { signal });
    if (signal.aborted) return;
    search.results = page === 1 ? found : [...search.results!, ...found];
    search.more = found.length === PAGE;
    for (const product of found) stock[product.id] = product.stock;
  } catch {
    if (signal.aborted) return;
    if (page === 1) search.results = null;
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

function total() {
  const full = order.lines.reduce((sum, line) => sum + line.price * line.quantity, 0);
  return Math.round((full * (100 - order.percent)) / 100);
}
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

async function applyCode() {
  const code = discount.code.trim();
  discount.failed = false;
  try {
    const url = `/api/discounts/${encodeURIComponent(code)}`;
    const { percent } = await request<{ percent: number }>(url);
    Object.assign(order, { code, percent });
  } catch {
    discount.failed = true;
  }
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
        code: order.code || undefined,
        lines: order.lines.map(({ id, quantity }) => ({ id, quantity })),
      }),
    });
    sending.number = number;
    Object.assign(order, { ...empty, lines: [] });
    discount.code = "";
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
  ${search.more && html`<button data-testid="more" disabled=${search.running} @click=${findMore}>More</button>`}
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
    <input aria-label="Discount code" data-testid="code" value=${bind(discount, "code")} />
    <button type="button" data-testid="apply-code" @click=${applyCode}>Apply</button>
    ${discount.failed && html`<p data-testid="code-error">There is no such code.</p>`}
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
