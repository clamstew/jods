import { computed, define, html, render, store } from "jods/web";

type Product = { id: string; name: string; price: number; stock: number };
type Line = {
  id: string;
  name: string;
  price: number;
  quantity: number;
  typed: string | null; // what is in the field while someone types, also when it is not a number
};

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, options);
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.error ?? "The server has a problem. Please try again.");
  }
  return response.json();
}

const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;

// How many there are of each product, by id. A search brings new numbers too.
const stock = store({} as Record<string, number>);

setInterval(async () => {
  try {
    Object.assign(stock, await request<Record<string, number>>("/api/stock"));
  } catch {
    // Keep the last numbers and ask again next time.
  }
}, 5000);

const search = store({
  text: "",
  state: "idle" as "idle" | "searching" | "failed",
  results: null as Product[] | null,
});

function setSearchText(text: string) {
  const changed = text.trim() !== search.text.trim();
  search.text = text;
  if (changed) find();
}

let latest = new AbortController();

async function find() {
  latest.abort();
  latest = new AbortController();
  const { signal } = latest;
  const q = search.text.trim();
  if (!q) {
    search.results = null;
    search.state = "idle";
    return;
  }
  search.state = "searching";
  await new Promise((done) => setTimeout(done, 200)); // more letters may come
  if (signal.aborted) return;
  try {
    const found = await request<Product[]>(`/api/products?q=${encodeURIComponent(q)}`, { signal });
    if (signal.aborted) return;
    for (const product of found) stock[product.id] = product.stock;
    search.results = found;
    search.state = "idle";
  } catch {
    if (signal.aborted) return;
    search.results = null;
    search.state = "failed";
  }
}

const order = store({
  lines: [] as Line[],
  email: "",
  note: "",
  sending: false,
  error: "",
  number: "",
  total: computed((): number => order.lines.reduce((sum, line) => sum + line.price * line.quantity, 0)),
  canSend: computed(
    (): boolean =>
      !order.sending &&
      order.email.trim() !== "" &&
      order.lines.length > 0 &&
      order.lines.every((line) => line.quantity > 0),
  ),
});

function add({ id, name, price }: Product) {
  const line = order.lines.find((line) => line.id === id);
  if (line) line.quantity++;
  else order.lines.push({ id, name, price, quantity: 1, typed: null });
}

function typeQuantity(line: Line, typed: string) {
  line.typed = typed;
  line.quantity = Math.max(0, Math.floor(Number(typed)));
}

async function send(event: Event) {
  event.preventDefault();
  if (!order.canSend) return;
  order.sending = true;
  order.error = "";
  order.number = "";
  try {
    const answer = await request<{ number: string }>("/api/orders", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: order.email.trim(),
        note: order.note,
        lines: order.lines.map(({ id, quantity }) => ({ id, quantity })),
      }),
    });
    order.number = answer.number;
    order.lines = [];
    order.email = "";
    order.note = "";
  } catch (error) {
    order.error = (error as Error).message;
  }
  order.sending = false;
}

// Some tags below touch: a space or a new line between two fields or buttons is a gap on the page.

define("product-search", () => html`
  <section>
    <h2>Products</h2>
    <input
      type="search"
      aria-label="Search"
      data-testid="search"
      .value=${search.text}
      @input=${(e) => setSearchText(e.target.value)}
    />
    ${search.state === "searching" && html`<p data-testid="searching">Searching…</p>`}
    ${search.state === "failed" && html`
      <p data-testid="search-error">
        The search failed.<button data-testid="retry" @click=${find}>Try again</button>
      </p>
    `}
    ${search.results?.length === 0 && html`<p data-testid="no-results">Nothing found</p>`}
    <ul>
      ${search.results?.map((product) => html`
        <li key=${product.id} data-testid="result">
          <span data-testid="result-name">${product.name}</span>
          <span data-testid="result-price">${money(product.price)}</span>
          <span data-testid="result-stock">${stock[product.id]} in stock</span
          ><button data-testid="add-to-basket" @click=${() => add(product)}>Add</button>
        </li>
      `)}
    </ul>
  </section>
`);

define("order-form", () => html`
  <form @submit=${send}>
    <h2>Order</h2>
    <ul>
      ${order.lines.map((line) => html`
        <li key=${line.id} data-testid="line">
          <span data-testid="line-name">${line.name}</span
          ><input
            type="number"
            min="1"
            aria-label="Quantity"
            data-testid="quantity"
            .value=${line.typed ?? line.quantity}
            @input=${(e) => typeQuantity(line, e.target.value)}
            @blur=${() => (line.typed = null)}
          /><button
            type="button"
            data-testid="line-remove"
            @click=${() => (order.lines = order.lines.filter((other) => other.id !== line.id))}
          >Remove</button
          >${line.quantity > stock[line.id] &&
          html`<strong data-testid="line-warning">Only ${stock[line.id]} in stock</strong>`}
        </li>
      `)}
    </ul>
    <p>Total: <span data-testid="total">${money(order.total)}</span></p>
    <input
      type="email"
      aria-label="Email"
      data-testid="email"
      .value=${order.email}
      @input=${(e) => (order.email = e.target.value)}
    /><textarea
      aria-label="Note"
      data-testid="note"
      .value=${order.note}
      @input=${(e) => (order.note = e.target.value)}
    ></textarea
    ><button data-testid="send" ?disabled=${!order.canSend}>Send order</button>
    ${order.error && html`<p data-testid="order-error">${order.error}</p>`}
    ${order.number && html`<p>Order <b data-testid="order-number">${order.number}</b> is sent</p>`}
  </form>
`);

render(document.querySelector("#app")!, html`
  <main>
    <h1>Tea shop</h1>
    <product-search></product-search>
    <order-form></order-form>
  </main>
`);
