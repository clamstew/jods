import { render } from "preact";
import { useEffect } from "preact/hooks";
import { computed, signal } from "@preact/signals";

type Product = { id: string; name: string; price: number; stock: number };
type Line = { id: string; name: string; price: number; quantity: string };
type Results = {
  text: string;
  status: "idle" | "loading" | "done" | "error";
  items: Product[];
};

const PAGE_SIZE = 20;
const MAX_PAGES = 100;
const SEARCH_DELAY = 500;
const STOCK_DELAY = 5000;
const DEFAULT_ORDER_ERROR = "The order could not be sent. Please try again.";

// State shared by the page.
const query = signal("");
const results = signal<Results>({ text: "", status: "idle", items: [] });
const stock = signal<Record<string, number>>({});
const basket = signal<Line[]>([]);
const email = signal("");
const note = signal("");
const sending = signal(false);
const orderError = signal("");
const orderNumber = signal("");

const total = computed(() =>
  basket.value.reduce((sum, line) => {
    const quantity = parseQuantity(line.quantity);
    return quantity === null ? sum : sum + line.price * quantity;
  }, 0)
);

const canSend = computed(
  () => basket.value.length > 0 && email.value.trim() !== "" && !sending.value
);

// A quantity is valid when it is a whole number of at least 1.
function parseQuantity(text: string): number | null {
  const trimmed = text.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const n = Number(trimmed);
  return Number.isSafeInteger(n) && n >= 1 ? n : null;
}

function formatPrice(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

function stockOf(product: Product): number {
  return stock.value[product.id] ?? product.stock;
}

// Search

let debounceTimer: number | undefined;
let inFlight: AbortController | undefined;

async function fetchProducts(text: string, signal: AbortSignal): Promise<Product[]> {
  const found: Product[] = [];
  const seen = new Set<string>();
  for (let page = 1; page <= MAX_PAGES; page++) {
    const url = `/api/products?q=${encodeURIComponent(text)}&page=${page}`;
    const response = await fetch(url, { signal });
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok || !Array.isArray(body)) throw new Error("Search failed");
    const products = body as Product[];
    let added = 0;
    for (const product of products) {
      if (!seen.has(product.id)) {
        seen.add(product.id);
        found.push(product);
        added++;
      }
    }
    if (products.length < PAGE_SIZE || added === 0) break;
  }
  return found;
}

function runSearch(text: string) {
  window.clearTimeout(debounceTimer);
  inFlight?.abort();
  const controller = new AbortController();
  inFlight = controller;
  results.value = { text, status: "loading", items: [] };

  fetchProducts(text, controller.signal).then(
    (items) => {
      if (controller.signal.aborted) return;
      inFlight = undefined;
      // Fill in stock numbers that the stock poll has not given yet.
      const fromSearch = Object.fromEntries(items.map((p) => [p.id, p.stock]));
      stock.value = { ...fromSearch, ...stock.value };
      results.value = { text, status: "done", items };
    },
    () => {
      if (controller.signal.aborted) return;
      inFlight = undefined;
      results.value = { text, status: "error", items: [] };
    }
  );
}

function onSearchInput(value: string) {
  const before = query.value.trim();
  query.value = value;
  const text = value.trim();
  if (text === before) return; // only spaces changed; the list still belongs to this text

  window.clearTimeout(debounceTimer);
  inFlight?.abort();
  inFlight = undefined;
  // Hide the old list: it belongs to the old text.
  results.value = { text: "", status: "idle", items: [] };
  if (text === "") return;
  debounceTimer = window.setTimeout(() => runSearch(text), SEARCH_DELAY);
}

function retrySearch() {
  const text = query.value.trim();
  if (text !== "") runSearch(text);
}

// Stock

async function pollStock(stopped: () => boolean): Promise<void> {
  try {
    const response = await fetch("/api/stock");
    if (!response.ok) throw new Error("Stock failed");
    const data: unknown = await response.json();
    if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("Bad stock");
    const numbers: Record<string, number> = {};
    for (const [id, value] of Object.entries(data)) {
      if (typeof value === "number") numbers[id] = value;
    }
    if (!stopped()) stock.value = { ...stock.value, ...numbers };
  } catch {
    // Keep the last numbers; ask again below.
  }
}

// Basket

function addToBasket(product: Product) {
  const lines = basket.value;
  if (lines.some((line) => line.id === product.id)) {
    basket.value = lines.map((line) => {
      if (line.id !== product.id) return line;
      const current = parseQuantity(line.quantity) ?? 0;
      return { ...line, quantity: String(current + 1) };
    });
  } else {
    basket.value = [
      ...lines,
      { id: product.id, name: product.name, price: product.price, quantity: "1" },
    ];
  }
}

function setQuantity(id: string, quantity: string) {
  basket.value = basket.value.map((line) => (line.id === id ? { ...line, quantity } : line));
}

function removeLine(id: string) {
  basket.value = basket.value.filter((line) => line.id !== id);
}

// Order

async function sendOrder() {
  if (sending.value) return;
  const lines = basket.value;
  const customer = email.value.trim();
  if (lines.length === 0 || customer === "") return;

  const orderLines: { id: string; quantity: number }[] = [];
  for (const line of lines) {
    const quantity = parseQuantity(line.quantity);
    if (quantity === null) {
      orderError.value = `Check the quantity of ${line.name}: use a whole number, 1 or more.`;
      return;
    }
    orderLines.push({ id: line.id, quantity });
  }

  orderError.value = "";
  sending.value = true;
  let taken = false;
  let message = DEFAULT_ORDER_ERROR;
  try {
    const response = await fetch("/api/orders", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: customer, note: note.value.trim(), lines: orderLines }),
    });
    const body: unknown = await response.json().catch(() => null);
    if (response.ok) {
      taken = true;
      const number = (body as { number?: unknown } | null)?.number;
      orderNumber.value = number === undefined || number === null ? "" : String(number);
      basket.value = [];
      email.value = "";
      note.value = "";
    } else {
      const serverMessage = (body as { error?: unknown } | null)?.error;
      if (typeof serverMessage === "string" && serverMessage !== "") message = serverMessage;
    }
  } catch {
    // Network problem: keep the default message and everything the user typed.
  } finally {
    sending.value = false;
  }
  if (!taken) orderError.value = message;
}

// Page

function App() {
  useEffect(() => {
    let stopped = false;
    let timer: number | undefined;
    const loop = async () => {
      await pollStock(() => stopped);
      if (!stopped) timer = window.setTimeout(loop, STOCK_DELAY);
    };
    loop();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, []);

  const text = query.value.trim();
  const result = results.value;
  const showing = text !== "" && result.text === text;
  const lines = basket.value;

  return (
    <main>
      <h1>Tea shop orders</h1>

      <section>
        <h2>Find products</h2>
        <input
          data-testid="search"
          placeholder="Search products"
          value={query.value}
          onInput={(event) => onSearchInput(event.currentTarget.value)}
        />

        {showing && result.status === "loading" && <p data-testid="searching">Searching…</p>}

        {showing && result.status === "error" && (
          <p data-testid="search-error">
            Search failed. <button type="button" data-testid="retry" onClick={retrySearch}>Try again</button>
          </p>
        )}

        {showing && result.status === "done" && result.items.length === 0 && (
          <p data-testid="no-results">No products found.</p>
        )}

        {showing && result.status === "done" && result.items.length > 0 && (
          <ul class="products">
            {result.items.map((product) => (
              <li key={product.id} data-testid="result">
                <span data-testid="result-name">{product.name}</span>{" "}
                <span data-testid="result-price">{formatPrice(product.price)}</span>{" "}
                <span data-testid="result-stock">{`${stockOf(product)} in stock`}</span>{" "}
                <button type="button" data-testid="add-to-basket" onClick={() => addToBasket(product)}>
                  Add to basket
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2>Basket</h2>
        {lines.length === 0 ? (
          <p>The basket is empty.</p>
        ) : (
          <ul class="basket">
            {lines.map((line) => {
              const quantity = parseQuantity(line.quantity);
              const inStock = stock.value[line.id];
              const tooMany = quantity !== null && inStock !== undefined && quantity > inStock;
              return (
                <li key={line.id} data-testid="line">
                  <span data-testid="line-name">{line.name}</span>{" "}
                  <input
                    type="number"
                    min="1"
                    step="1"
                    data-testid="quantity"
                    value={line.quantity}
                    onInput={(event) => setQuantity(line.id, event.currentTarget.value)}
                  />{" "}
                  <button type="button" data-testid="line-remove" onClick={() => removeLine(line.id)}>
                    Remove
                  </button>
                  {tooMany && <span data-testid="line-warning"> Only {inStock} in stock</span>}
                </li>
              );
            })}
          </ul>
        )}
        <p>
          Total: <span data-testid="total">{formatPrice(total.value)}</span>
        </p>
      </section>

      <section>
        <h2>Send the order</h2>
        <label>
          Email{" "}
          <input
            data-testid="email"
            type="email"
            value={email.value}
            onInput={(event) => (email.value = event.currentTarget.value)}
          />
        </label>
        <br />
        <label>
          Note
          <br />
          <textarea
            data-testid="note"
            rows={3}
            value={note.value}
            onInput={(event) => (note.value = event.currentTarget.value)}
          />
        </label>
        <br />
        <button type="button" data-testid="send" disabled={!canSend.value} onClick={sendOrder}>
          {sending.value ? "Sending…" : "Send order"}
        </button>

        {orderError.value !== "" && <p data-testid="order-error">{orderError.value}</p>}

        {orderNumber.value !== "" && (
          <p>
            Order taken: <span data-testid="order-number">{orderNumber.value}</span>
          </p>
        )}
      </section>
    </main>
  );
}

render(<App />, document.querySelector("#app")!);
