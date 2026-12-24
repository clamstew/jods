import { html, nothing, render } from "lit-html";
import { live } from "lit-html/directives/live.js";
import { repeat } from "lit-html/directives/repeat.js";

type Product = { id: string; name: string; price: number; stock: number };
type Line = { id: string; name: string; price: number; quantity: number };

const search = { text: "", results: null as Product[] | null, running: false, failed: false };
const stock: Record<string, number> = {};
const order = { lines: [] as Line[], email: "", note: "" };
const sending = { busy: false, error: "", number: "" };
/** What is in the quantity field with the focus, also when it is not a number at the moment. */
let typed: { id: string; text: string } | null = null;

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
  update();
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
  update();
}

setInterval(async () => {
  try {
    Object.assign(stock, await request("/api/stock"));
    update();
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
  update();
}

function removeLine(line: Line) {
  order.lines.splice(order.lines.indexOf(line), 1);
  update();
}

async function sendOrder(event: SubmitEvent) {
  event.preventDefault();
  if (!canSend()) return;
  Object.assign(sending, { busy: true, error: "", number: "" });
  update();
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
  update();
}

const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;
const value = (event: Event) => (event.target as HTMLInputElement).value;

const result = (product: Product) => html`
  <li data-testid="result">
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
    .value=${live(search.text)}
    @input=${(event: Event) => find(value(event))}
  />
  ${search.running ? html`<p data-testid="searching">Searching…</p>` : nothing}
  ${search.failed
    ? html`<p data-testid="search-error">
        The search failed.
        <button data-testid="retry" @click=${() => find()}>Try again</button>
      </p>`
    : nothing}
  ${search.results?.length === 0 ? html`<p data-testid="no-results">Nothing found</p>` : nothing}
  <ul>
    ${repeat(search.results ?? [], (product) => product.id, result)}
  </ul>
`;

const basketLine = (line: Line) => html`
  <li data-testid="line">
    <span data-testid="line-name">${line.name}</span>
    <input
      type="number"
      min="1"
      aria-label="Quantity"
      data-testid="quantity"
      .value=${live(typed?.id === line.id ? typed.text : String(line.quantity))}
      @input=${(event: Event) => {
        typed = { id: line.id, text: value(event) };
        line.quantity = Math.max(0, Math.floor(Number(typed.text)));
        update();
      }}
      @blur=${() => {
        typed = null;
        update();
      }}
    />
    <button type="button" data-testid="line-remove" @click=${() => removeLine(line)}>Remove</button>
    ${line.quantity > (stock[line.id] ?? Infinity)
      ? html`<strong data-testid="line-warning">Only ${stock[line.id]} in stock</strong>`
      : nothing}
  </li>
`;

const orderForm = () => html`
  <h2>Order</h2>
  <form @submit=${sendOrder}>
    <ul>
      ${repeat(order.lines, (line) => line.id, basketLine)}
    </ul>
    <p>Total: <span data-testid="total">${money(total())}</span></p>
    <input
      type="email"
      aria-label="Email"
      data-testid="email"
      .value=${live(order.email)}
      @input=${(event: Event) => {
        order.email = value(event);
        update();
      }}
    />
    <textarea
      aria-label="Note"
      data-testid="note"
      .value=${live(order.note)}
      @input=${(event: Event) => (order.note = value(event))}
    ></textarea>
    <button data-testid="send" ?disabled=${!canSend()}>Send order</button>
    ${sending.error ? html`<p data-testid="order-error">${sending.error}</p>` : nothing}
    ${sending.number
      ? html`<p>Order <b data-testid="order-number">${sending.number}</b> is sent</p>`
      : nothing}
  </form>
`;

function update() {
  render(
    html`<h1>Tea shop</h1>${products()}${orderForm()}`,
    document.querySelector<HTMLElement>("#app")!
  );
}
update();
