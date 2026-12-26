import { draw, html, state } from "record";

type Product = { id: string; name: string; price: number; stock: number };
type Line = { id: string; name: string; price: number; quantity: number };

const search = state({ text: "", results: null as Product[] | null, running: false, failed: false });
const shop = state({ stock: {} as Record<string, number> });
const order = state({ lines: [] as Line[], email: "", note: "" });
const sending = state({ busy: false, error: "", number: "" });
/** What is in the quantity field with the focus, also when it is not a number at the moment. */
const typed = state({ id: "", text: "" });

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, options);
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.error ?? "The server has a problem. Please try again.");
  }
  return response.json();
}

let controller = new AbortController();

function find(text = search.text) {
  controller.abort();
  controller = new AbortController();
  const { signal } = controller;
  const q = text.trim();
  Object.assign(search, { text, running: q !== "", failed: false });
  if (!q) search.results = null;
  else setTimeout(() => load(q, signal), 200);
}

async function load(q: string, signal: AbortSignal) {
  if (signal.aborted) return;
  try {
    const found = await request<Product[]>(`/api/products?q=${encodeURIComponent(q)}`, { signal });
    if (signal.aborted) return;
    search.results = found;
    for (const { id, stock } of found) shop.stock[id] = stock;
  } catch {
    if (signal.aborted) return;
    search.results = null;
    search.failed = true;
  }
  search.running = false;
}

setInterval(async () => {
  try {
    Object.assign(shop.stock, await request("/api/stock"));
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
const value = (event: Event) => (event.target as HTMLInputElement).value;

const result = (product: Product) => html`
  <li key=${product.id} data-testid="result">
    <span data-testid="result-name">${product.name}</span>
    <span data-testid="result-price">${money(product.price)}</span>
    <span data-testid="result-stock">${shop.stock[product.id]} in stock</span>
    <button data-testid="add-to-basket" @click=${() => addToBasket(product)}>Add</button>
  </li>
`;

const products = () => html`
  <h2>Products</h2>
  <input
    type="search"
    aria-label="Search"
    data-testid="search"
    .value=${search.text}
    @input=${(event: Event) => find(value(event))}
  />
  ${search.running && html`<p data-testid="searching">Searching…</p>`}
  ${search.failed &&
  html`<p data-testid="search-error">
    The search failed.
    <button data-testid="retry" @click=${() => find()}>Try again</button>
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
      .value=${typed.id === line.id ? typed.text : line.quantity}
      @input=${(event: Event) => {
        Object.assign(typed, { id: line.id, text: value(event) });
        line.quantity = Math.max(0, Math.floor(Number(typed.text)));
      }}
      @blur=${() => (typed.id = "")}
    />
    <button
      type="button"
      data-testid="line-remove"
      @click=${() => (order.lines = order.lines.filter((other) => other !== line))}
    >
      Remove
    </button>
    ${line.quantity > shop.stock[line.id] &&
    html`<strong data-testid="line-warning">Only ${shop.stock[line.id]} in stock</strong>`}
  </li>
`;

const orderForm = () => html`
  <h2>Order</h2>
  <form @submit=${sendOrder}>
    <ul>
      ${order.lines.map(basketLine)}
    </ul>
    <p>Total: <span data-testid="total">${money(total())}</span></p>
    <input
      type="email"
      aria-label="Email"
      data-testid="email"
      .value=${order.email}
      @input=${(event: Event) => (order.email = value(event))}
    />
    <textarea
      aria-label="Note"
      data-testid="note"
      .value=${order.note}
      @input=${(event: Event) => (order.note = value(event))}
    ></textarea>
    <button data-testid="send" ?disabled=${!canSend()}>Send order</button>
    ${sending.error && html`<p data-testid="order-error">${sending.error}</p>`}
    ${sending.number &&
    html`<p>Order <b data-testid="order-number">${sending.number}</b> is sent</p>`}
  </form>
`;

draw(() => html`<h1>Tea shop</h1>${products()}${orderForm()}`);
