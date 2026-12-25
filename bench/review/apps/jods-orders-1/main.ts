import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

type Product = { id: string; name: string; price: number; stock: number };
type Line = { id: string; name: string; price: number; quantity: number; stock: number };

const PAGE_SIZE = 20;
const MAX_PAGES = 50;
const DEBOUNCE_MS = 300;
const STOCK_EVERY_MS = 5000;

const search = store({
  text: "",
  status: "idle" as "idle" | "waiting" | "searching" | "done" | "error",
  list: [] as Product[],
});
const stock = store({ byId: {} as Record<string, number> });
const basket = store({ lines: [] as Line[] });
const order = store({ email: "", note: "", sending: false, error: "", number: "" });

const money = (cents: number) =>
  `$${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
const stockOf = (id: string, fallback: number) => stock.byId[id] ?? fallback;

// ---- Search ----

let timer = 0;
let latest = 0;
let controller: AbortController | undefined;

// Ends any pending or running search, so its answer can no longer be shown.
function cancelSearch() {
  latest++;
  clearTimeout(timer);
  controller?.abort();
  controller = undefined;
}

async function runSearch() {
  cancelSearch();
  const call = latest;
  const q = search.text.trim();
  if (!q) {
    search.status = "idle";
    search.list = [];
    return;
  }
  const ac = new AbortController();
  controller = ac;
  search.status = "searching";
  search.list = [];
  try {
    const found: Product[] = [];
    for (let page = 1; page <= MAX_PAGES; page++) {
      const response = await fetch(
        `/api/products?q=${encodeURIComponent(q)}&page=${page}`,
        { signal: ac.signal }
      );
      if (!response.ok) throw new Error("search failed");
      const batch: unknown = await response.json();
      if (!Array.isArray(batch)) throw new Error("bad answer");
      found.push(...(batch as Product[]));
      if (batch.length < PAGE_SIZE) break;
    }
    if (call !== latest) return;
    search.list = found;
    search.status = "done";
  } catch {
    if (call !== latest) return;
    search.list = [];
    search.status = "error";
  }
}

function typed(text: string) {
  cancelSearch();
  search.text = text;
  search.list = [];
  if (text.trim()) {
    search.status = "waiting";
    timer = window.setTimeout(runSearch, DEBOUNCE_MS);
  } else {
    search.status = "idle";
  }
}

// ---- Stock ----

async function pollStock() {
  try {
    const response = await fetch("/api/stock");
    if (!response.ok) throw new Error("stock failed");
    const data: unknown = await response.json();
    if (data && typeof data === "object" && !Array.isArray(data)) {
      stock.byId = data as Record<string, number>;
    }
  } catch {
    // Keep the last numbers; ask again below.
  }
  window.setTimeout(pollStock, STOCK_EVERY_MS);
}

// ---- Basket ----

function addToBasket(p: Product) {
  const line = basket.lines.find((l) => l.id === p.id);
  if (line) {
    line.quantity++;
  } else {
    basket.lines.push({ id: p.id, name: p.name, price: p.price, quantity: 1, stock: p.stock });
  }
}

function removeLine(id: string) {
  const index = basket.lines.findIndex((l) => l.id === id);
  if (index >= 0) basket.lines.splice(index, 1);
}

// While typing, only valid whole numbers are taken. On change, anything else becomes a valid number.
function setQuantity(id: string, input: HTMLInputElement, final: boolean) {
  const line = basket.lines.find((l) => l.id === id);
  if (!line) return;
  const n = Number(input.value);
  if (Number.isInteger(n) && n >= 1) {
    line.quantity = n;
  } else if (final) {
    line.quantity = Math.max(1, Math.floor(n) || 1);
  }
  if (final) input.value = String(line.quantity);
}

// ---- Order ----

async function sendOrder() {
  const email = order.email.trim();
  const lines = basket.lines.map((l) => ({ id: l.id, quantity: l.quantity }));
  if (order.sending || lines.length === 0 || !email) return;

  order.sending = true;
  order.error = "";
  let message = "The order could not be sent. Please try again.";
  try {
    const response = await fetch("/api/orders", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, note: order.note, lines }),
    });
    const data = await response.json().catch(() => null);
    if (response.ok) {
      order.number = String(data?.number ?? "");
      basket.lines = [];
      order.email = "";
      order.note = "";
      return;
    }
    if (typeof data?.error === "string" && data.error) message = data.error;
  } catch {
    // Network problem: keep the own message.
  } finally {
    order.sending = false;
  }
  order.error = message;
}

// ---- Components ----

class TeaSearch extends JodsElement {
  render() {
    return html`
      <div class="row">
        <input
          data-testid="search"
          placeholder="Search products"
          .value=${search.text}
          @input=${(event) => typed(event.target.value)}
        />
        <button data-testid="retry" type="button" @click=${() => runSearch()}>Search again</button>
      </div>
      ${search.status === "searching" ? html`<p data-testid="searching">Searching…</p>` : null}
      ${search.status === "error" ? html`<p data-testid="search-error">The search failed.</p>` : null}
      ${search.status === "done" && search.list.length === 0
        ? html`<p data-testid="no-results">No products found.</p>`
        : null}
      <ul>
        ${search.status === "done"
          ? search.list.map(
              (p) => html`<li key=${p.id} data-testid="result">
                <span data-testid="result-name">${p.name}</span>
                <span data-testid="result-price">${money(p.price)}</span>
                <span data-testid="result-stock">${stockOf(p.id, p.stock)} in stock</span>
                <button data-testid="add-to-basket" type="button" @click=${() => addToBasket(p)}>Add to basket</button>
              </li>`
            )
          : null}
      </ul>
    `;
  }
}

class TeaBasket extends JodsElement {
  render() {
    const total = basket.lines.reduce((sum, l) => sum + l.price * l.quantity, 0);
    return html`
      <h2>Basket</h2>
      <ul>
        ${basket.lines.map((line) => {
          const inStock = stockOf(line.id, line.stock);
          return html`<li key=${line.id} data-testid="line">
            <span data-testid="line-name">${line.name}</span>
            <input
              data-testid="quantity"
              type="number"
              min="1"
              step="1"
              .value=${line.quantity}
              @input=${(event) => setQuantity(line.id, event.target, false)}
              @change=${(event) => setQuantity(line.id, event.target, true)}
            />
            ${line.quantity > inStock
              ? html`<span data-testid="line-warning">Only ${inStock} in stock</span>`
              : null}
            <button data-testid="line-remove" type="button" @click=${() => removeLine(line.id)}>Remove</button>
          </li>`;
        })}
      </ul>
      <p>Total <span data-testid="total">${money(total)}</span></p>
    `;
  }
}

class TeaOrder extends JodsElement {
  render() {
    const disabled = basket.lines.length === 0 || order.email.trim() === "" || order.sending;
    return html`
      <form @submit=${(event) => {
        event.preventDefault();
        sendOrder();
      }}>
        <label>Email
          <input
            data-testid="email"
            type="email"
            .value=${order.email}
            @input=${(event) => (order.email = event.target.value)}
          />
        </label>
        <label>Note
          <textarea
            data-testid="note"
            .value=${order.note}
            @input=${(event) => (order.note = event.target.value)}
          ></textarea>
        </label>
        <button data-testid="send" type="submit" ?disabled=${disabled}>${order.sending ? "Sending…" : "Send order"}</button>
      </form>
      ${order.error ? html`<p data-testid="order-error">${order.error}</p>` : null}
      ${order.number
        ? html`<p>Order number <span data-testid="order-number">${order.number}</span></p>`
        : null}
    `;
  }
}

class TeaShop extends JodsElement {
  render() {
    return html`
      <h1>Tea shop orders</h1>
      <tea-search></tea-search>
      <tea-basket></tea-basket>
      <tea-order></tea-order>
    `;
  }
}

TeaSearch.define("tea-search");
TeaBasket.define("tea-basket");
TeaOrder.define("tea-order");
TeaShop.define("tea-shop");

document.querySelector("#app")!.append(document.createElement("tea-shop"));
pollStock();
