import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

type Product = { id: string; name: string; price: number; stock: number };
type Line = { id: string; name: string; price: number; qty: string };
type Status = "idle" | "searching" | "done" | "error";

// Everything on the page. Typed text lives here too, so renders never put old text back.
const state = store({
  query: "",
  status: "idle" as Status,
  results: [] as Product[],
  stock: {} as Partial<Record<string, number>>,
  lines: [] as Line[],
  email: "",
  note: "",
  sending: false,
  orderError: "",
  orderNumber: "",
});

const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;
const fieldValue = (e: Event) => (e.target as HTMLInputElement | HTMLTextAreaElement).value;

// A basket quantity is a whole number of 1 or more. Anything else counts as 0 and blocks sending.
function quantityOf(line: Line): number {
  const text = line.qty.trim();
  const n = Number(text);
  return text !== "" && Number.isInteger(n) && n >= 1 ? n : 0;
}

function stockOf(list: Product[]): Partial<Record<string, number>> {
  return Object.fromEntries(list.map((p) => [p.id, p.stock]));
}

// Search. Every change of the text cancels the search that is running, so the list always
// belongs to the text in the field.
let debounce: ReturnType<typeof setTimeout> | undefined;
let inFlight: AbortController | undefined;

function stopSearch() {
  clearTimeout(debounce);
  debounce = undefined;
  inFlight?.abort();
  inFlight = undefined;
}

function onSearchInput(text: string) {
  stopSearch();
  state.query = text;
  state.results = [];
  state.status = "idle";
  if (text.trim()) debounce = setTimeout(runSearch, 500);
}

async function runSearch() {
  stopSearch();
  const q = state.query.trim();
  if (!q) {
    state.results = [];
    state.status = "idle";
    return;
  }
  const controller = new AbortController();
  inFlight = controller;
  state.status = "searching";
  try {
    const res = await fetch(`/api/products?q=${encodeURIComponent(q)}`, { signal: controller.signal });
    const data: unknown = await res.json();
    if (!res.ok || !Array.isArray(data)) throw new Error("bad search answer");
    if (controller.signal.aborted) return;
    const found = data as Product[];
    state.results = found;
    state.stock = { ...stockOf(found), ...state.stock };
    state.status = "done";
  } catch {
    if (controller.signal.aborted) return;
    state.status = "error";
  }
}

// Stock. Asks again 5 seconds after each answer or failure; a failure keeps the last numbers.
async function pollStock() {
  try {
    const res = await fetch("/api/stock");
    const data: unknown = await res.json();
    if (!res.ok || typeof data !== "object" || data === null || Array.isArray(data)) {
      throw new Error("bad stock answer");
    }
    state.stock = { ...state.stock, ...(data as Partial<Record<string, number>>) };
  } catch {
    // Keep the last numbers.
  }
  setTimeout(pollStock, 5000);
}

// Basket
function addToBasket(p: Product) {
  const line = state.lines.find((l) => l.id === p.id);
  if (line) {
    line.qty = String(quantityOf(line) + 1);
  } else {
    state.lines.push({ id: p.id, name: p.name, price: p.price, qty: "1" });
  }
}

function removeLine(id: string) {
  state.lines = state.lines.filter((l) => l.id !== id);
}

// Order
async function sendOrder() {
  if (state.sending || state.lines.length === 0 || !state.email.trim()) return;
  if (state.lines.some((l) => quantityOf(l) === 0)) {
    state.orderError = "Each quantity must be a whole number, 1 or more.";
    return;
  }
  const body = {
    email: state.email.trim(),
    note: state.note.trim(),
    lines: state.lines.map((l) => ({ id: l.id, quantity: quantityOf(l) })),
  };
  state.sending = true;
  state.orderError = "";
  state.orderNumber = "";
  try {
    const res = await fetch("/api/orders", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const data: unknown = await res.json().catch(() => null);
    const number = (data as { number?: unknown } | null)?.number;
    if (res.ok && typeof number === "string") {
      state.orderNumber = number;
      state.lines = [];
      state.email = "";
      state.note = "";
    } else {
      const message = (data as { error?: unknown } | null)?.error;
      state.orderError =
        typeof message === "string" && message ? message : "The order could not be sent. Try again.";
    }
  } catch {
    state.orderError = "The order could not be sent. Try again.";
  } finally {
    state.sending = false;
  }
}

class OrderApp extends JodsElement {
  render() {
    const busy = state.sending;
    const total = state.lines.reduce((sum, line) => sum + line.price * quantityOf(line), 0);
    return html`
      <h1>Tea shop orders</h1>

      <h2>Search</h2>
      <input
        data-testid="search"
        type="search"
        placeholder="Product name"
        .value=${state.query}
        @input=${(e: Event) => onSearchInput(fieldValue(e))}
      />
      ${state.status === "searching" ? html`<p data-testid="searching">Searching...</p>` : null}
      ${state.status === "error"
        ? html`<p data-testid="search-error">The search failed.</p>
            <button data-testid="retry" @click=${runSearch}>Try again</button>`
        : null}
      ${state.status === "done" && state.results.length === 0
        ? html`<p data-testid="no-results">Nothing found.</p>`
        : null}
      <ul>
        ${state.status === "done"
          ? state.results.map(
              (p) => html`<li key=${p.id} data-testid="result">
                <span data-testid="result-name">${p.name}</span>
                <span data-testid="result-price">${money(p.price)}</span>
                <span data-testid="result-stock">${state.stock[p.id] ?? p.stock} in stock</span>
                <button data-testid="add-to-basket" ?disabled=${busy} @click=${() => addToBasket(p)}>
                  Add to basket
                </button>
              </li>`
            )
          : null}
      </ul>

      <h2>Basket</h2>
      <ul>
        ${state.lines.map((line) => {
          const stock = state.stock[line.id];
          const tooMany = stock !== undefined && quantityOf(line) > stock;
          return html`<li key=${line.id} data-testid="line">
            <span data-testid="line-name">${line.name}</span>
            <input
              data-testid="quantity"
              type="number"
              min="1"
              .value=${line.qty}
              ?disabled=${busy}
              @input=${(e: Event) => {
                line.qty = fieldValue(e);
              }}
            />
            ${tooMany ? html`<span data-testid="line-warning">Only ${stock} in stock</span>` : null}
            <button data-testid="line-remove" ?disabled=${busy} @click=${() => removeLine(line.id)}>
              Remove
            </button>
          </li>`;
        })}
      </ul>
      <p>Total <span data-testid="total">${money(total)}</span></p>

      <h2>Order</h2>
      <label>
        Email
        <input
          data-testid="email"
          type="email"
          .value=${state.email}
          ?disabled=${busy}
          @input=${(e: Event) => {
            state.email = fieldValue(e);
          }}
        />
      </label>
      <label>
        Note
        <textarea
          data-testid="note"
          .value=${state.note}
          ?disabled=${busy}
          @input=${(e: Event) => {
            state.note = fieldValue(e);
          }}
        ></textarea>
      </label>
      <button
        data-testid="send"
        ?disabled=${busy || state.lines.length === 0 || !state.email.trim()}
        @click=${sendOrder}
      >
        Send order
      </button>
      ${state.orderError ? html`<p data-testid="order-error">${state.orderError}</p>` : null}
      ${state.orderNumber
        ? html`<p>Order number <span data-testid="order-number">${state.orderNumber}</span></p>`
        : null}
    `;
  }
}
OrderApp.define("order-app");

document.querySelector("#app")!.append(document.createElement("order-app"));
pollStock();
