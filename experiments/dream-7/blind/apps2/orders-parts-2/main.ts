import { bind, html, mount, store } from "jods/web";

type Product = { id: string; name: string; price: number; stock: number };
type Line = { id: string; name: string; price: number; quantity: number | null };

// Search: what is typed, and the products that belong to one text.
const search = store({
  query: "",
  status: "idle" as "idle" | "searching" | "done" | "error",
  forText: "", // the trimmed text the products below were found for
  products: [] as Product[],
});

// Stock numbers by product id, refreshed every 5 seconds.
const stock = store({ values: {} as Record<string, number> });

// The basket and the order being typed. Nothing here is saved.
const basket = store({ lines: [] as Line[] });
const order = store({
  email: "",
  note: "",
  sending: false,
  error: null as string | null,
  number: null as string | null,
});

function money(cents: number): string {
  return "$" + (cents / 100).toFixed(2);
}

// A quantity that can be ordered, or 0 when it is empty or not a whole number above 0.
function validQty(line: Line): number {
  const q = line.quantity;
  return q !== null && Number.isInteger(q) && q > 0 ? q : 0;
}

function total(): number {
  return basket.lines.reduce((sum, line) => sum + line.price * validQty(line), 0);
}

function stockOf(id: string, fallback?: number): number | undefined {
  const known: number | undefined = stock.values[id];
  return known ?? fallback;
}

// ---- Stock ----

async function pollStock() {
  try {
    const res = await fetch("/api/stock");
    if (!res.ok) throw new Error(`stock ${res.status}`);
    stock.values = (await res.json()) as Record<string, number>;
  } catch {
    // Keep the last numbers. The next try is 5 seconds after this one.
  }
  setTimeout(pollStock, 5000);
}

// ---- Search ----

let timer: ReturnType<typeof setTimeout> | undefined;
let controller: AbortController | null = null;
let searchId = 0;

// Called on each key. Any search still running is dropped, and a new one starts after a pause.
function onType() {
  clearTimeout(timer);
  searchId++;
  controller?.abort();
  controller = null;
  search.status = "idle";
  if (search.query.trim() === "") {
    search.products = [];
    search.forText = "";
    return;
  }
  timer = setTimeout(runSearch, 300);
}

async function runSearch() {
  const key = search.query.trim();
  const id = ++searchId;
  controller?.abort();
  if (key === "") return;
  const ctl = new AbortController();
  controller = ctl;
  search.status = "searching";
  try {
    const res = await fetch(`/api/products?q=${encodeURIComponent(key)}`, { signal: ctl.signal });
    if (!res.ok) throw new Error(`search ${res.status}`);
    const data = (await res.json()) as Product[];
    if (id !== searchId) return;
    search.products = data;
    search.forText = key;
    search.status = "done";
  } catch {
    if (id !== searchId) return;
    search.products = [];
    search.forText = key;
    search.status = "error";
  }
}

// ---- Basket ----

function addToBasket(product: Product) {
  const line = basket.lines.find(l => l.id === product.id);
  if (line) {
    line.quantity = (line.quantity ?? 0) + 1;
    return;
  }
  basket.lines.push({ id: product.id, name: product.name, price: product.price, quantity: 1 });
}

function removeLine(id: string) {
  basket.lines = basket.lines.filter(l => l.id !== id);
}

// ---- Order ----

async function sendOrder() {
  if (order.sending) return;
  const email = order.email.trim();
  if (basket.lines.length === 0 || email === "") return;
  order.error = null;

  const lines: { id: string; quantity: number }[] = [];
  for (const line of basket.lines) {
    const q = line.quantity;
    if (q === null || !Number.isInteger(q) || q < 1) {
      order.error = `Please enter a whole number of at least 1 for ${line.name}.`;
      return;
    }
    lines.push({ id: line.id, quantity: q });
  }

  order.sending = true;
  try {
    const res = await fetch("/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, note: order.note, lines }),
    });
    if (!res.ok) {
      let message = "";
      try {
        message = ((await res.json()) as { error?: string }).error ?? "";
      } catch {
        // No readable text from the server.
      }
      order.error = message || "The order could not be sent. Please try again.";
    } else {
      const data = (await res.json()) as { number: string };
      order.number = String(data.number);
      basket.lines = [];
      order.email = "";
      order.note = "";
    }
  } catch {
    order.error = "The order could not be sent. Check the connection and try again.";
  } finally {
    order.sending = false;
  }
}

// ---- Views ----

function resultRow(product: Product) {
  const n = stockOf(product.id, product.stock) ?? product.stock;
  return html`
    <li key=${product.id} data-testid="result">
      <span data-testid="result-name">${product.name}</span>
      <span data-testid="result-price">${money(product.price)}</span>
      <span data-testid="result-stock">${n + " in stock"}</span>
      <button data-testid="add-to-basket" @click=${() => addToBasket(product)}>Add to basket</button>
    </li>
  `;
}

function lineRow(line: Line) {
  const s = stockOf(line.id);
  const tooMany = s !== undefined && (line.quantity ?? 0) > s;
  return html`
    <li key=${line.id} data-testid="line">
      <span data-testid="line-name">${line.name}</span>
      <input type="number" min="1" data-testid="quantity" value=${bind(line, "quantity")} />
      <button data-testid="line-remove" @click=${() => removeLine(line.id)}>Remove</button>
      ${tooMany ? html`<span data-testid="line-warning">Only ${s} in stock</span>` : null}
    </li>
  `;
}

mount("#app", () => {
  const query = search.query.trim();
  const showing = query !== "" && search.forText === query;
  const canSend = basket.lines.length > 0 && order.email.trim() !== "" && !order.sending;

  return html`
    <h1>Tea shop orders</h1>

    <label>Search <input data-testid="search" value=${bind(search, "query")} @input=${onType} /></label>
    ${search.status === "searching" ? html`<p data-testid="searching">Searching…</p>` : null}
    ${showing && search.status === "error"
      ? html`<p data-testid="search-error">The search failed.</p>
          <button data-testid="retry" @click=${runSearch}>Try again</button>`
      : null}
    ${showing && search.status === "done" && search.products.length === 0
      ? html`<p data-testid="no-results">No products found.</p>`
      : null}
    ${showing && search.status === "done" ? html`<ul>${search.products.map(resultRow)}</ul>` : null}

    <h2>Basket</h2>
    <ul>${basket.lines.map(lineRow)}</ul>
    <p>Total <span data-testid="total">${money(total())}</span></p>

    <label>Email <input type="email" data-testid="email" value=${bind(order, "email")} /></label>
    <label>Note <textarea data-testid="note" value=${bind(order, "note")}></textarea></label>
    <button data-testid="send" ?disabled=${!canSend} @click=${sendOrder}>Send order</button>
    ${order.error !== null ? html`<p data-testid="order-error">${order.error}</p>` : null}
    ${order.number !== null
      ? html`<p>Order taken. Number: <span data-testid="order-number">${order.number}</span></p>`
      : null}
  `;
});

pollStock();
