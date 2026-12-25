import { render } from "preact";
import { useEffect, useState } from "preact/hooks";

type Product = { id: string; name: string; price: number; stock: number };
type Line = { id: string; name: string; price: number; quantity: number };
type SearchState = { q: string; status: "loading" | "ok" | "error"; items: Product[] };

const DEBOUNCE_MS = 400;
const STOCK_MS = 5000;
const PAGE_SIZE = 20;
const MAX_PAGES = 50;
const FAILED_SEARCH = "The search failed.";
const FAILED_ORDER = "The order could not be sent. Please try again.";

class ApiError extends Error {}

function money(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

// Reads the answer. Throws when the status is an error, with the server's text if it sent one.
async function readJson(response: Response): Promise<unknown> {
  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  if (!response.ok) {
    const error =
      data && typeof data === "object" && "error" in data ? (data as { error: unknown }).error : undefined;
    throw new ApiError(typeof error === "string" ? error : "");
  }
  return data;
}

// Loads every page of products for the text. `isCurrent` tells whether the text is still the one in the field.
async function findProducts(q: string, isCurrent: () => boolean): Promise<Product[]> {
  const found = new Map<string, Product>();
  for (let page = 1; page <= MAX_PAGES; page++) {
    const response = await fetch(`/api/products?q=${encodeURIComponent(q)}&page=${page}`);
    const data = await readJson(response);
    if (!Array.isArray(data)) throw new ApiError("");
    if (!isCurrent()) return [];
    for (const product of data as Product[]) found.set(product.id, product);
    if (data.length < PAGE_SIZE) break;
  }
  return [...found.values()];
}

function App() {
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [search, setSearch] = useState<SearchState>({ q: "", status: "ok", items: [] });
  const [stock, setStock] = useState<Partial<Record<string, number>>>({});
  const [basket, setBasket] = useState<Line[]>([]);
  const [drafts, setDrafts] = useState<Partial<Record<string, string>>>({});
  const [email, setEmail] = useState("");
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);
  const [orderError, setOrderError] = useState("");
  const [orderNumber, setOrderNumber] = useState<string | null>(null);

  // The search waits until the user stops typing for a moment.
  useEffect(() => {
    const q = text.trim();
    if (q === "") {
      setQuery("");
      return;
    }
    const timer = setTimeout(() => setQuery(q), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [text]);

  // Runs the search for the debounced text. Answers for an older text are dropped.
  useEffect(() => {
    if (query === "") return;
    let ignore = false;
    setSearch({ q: query, status: "loading", items: [] });
    findProducts(query, () => !ignore).then(
      (items) => {
        if (ignore) return;
        setStock((prev) => ({ ...Object.fromEntries(items.map((p): [string, number] => [p.id, p.stock])), ...prev }));
        setSearch({ q: query, status: "ok", items });
      },
      () => {
        if (!ignore) setSearch({ q: query, status: "error", items: [] });
      },
    );
    return () => {
      ignore = true;
    };
  }, [query, attempt]);

  // Asks for the stock every 5 seconds. A failed try keeps the last numbers and asks again later.
  useEffect(() => {
    let ignore = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function poll() {
      try {
        const data = await readJson(await fetch("/api/stock"));
        if (!ignore && data && typeof data === "object") {
          setStock((prev) => ({ ...prev, ...(data as Record<string, number>) }));
        }
      } catch {
        // keep the numbers we have
      }
      if (!ignore) timer = setTimeout(poll, STOCK_MS);
    }
    poll();
    return () => {
      ignore = true;
      clearTimeout(timer);
    };
  }, []);

  // What is shown belongs to the text in the field, or nothing is shown.
  const trimmed = text.trim();
  const current = trimmed !== "" && search.q === trimmed ? search : null;
  const searching = trimmed !== "" && (current === null || current.status === "loading");
  const noResults = current?.status === "ok" && current.items.length === 0;
  const searchFailed = current?.status === "error";
  const results = current?.status === "ok" ? current.items : [];

  function addToBasket(p: Product) {
    dropDraft(p.id);
    setBasket((prev) =>
      prev.some((l) => l.id === p.id)
        ? prev.map((l) => (l.id === p.id ? { ...l, quantity: l.quantity + 1 } : l))
        : [...prev, { id: p.id, name: p.name, price: p.price, quantity: 1 }],
    );
  }

  function setQuantity(id: string, raw: string) {
    setDrafts((prev) => ({ ...prev, [id]: raw }));
    const n = Number(raw);
    if (Number.isInteger(n) && n >= 1) {
      setBasket((prev) => prev.map((l) => (l.id === id ? { ...l, quantity: n } : l)));
    }
  }

  function dropDraft(id: string) {
    setDrafts((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }

  function removeLine(id: string) {
    dropDraft(id);
    setBasket((prev) => prev.filter((l) => l.id !== id));
  }

  const total = basket.reduce((sum, l) => sum + l.price * l.quantity, 0);
  const canSend = basket.length > 0 && email.trim() !== "" && !sending;

  async function sendOrder() {
    if (!canSend) return;
    setSending(true);
    setOrderError("");
    try {
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          note,
          lines: basket.map((l) => ({ id: l.id, quantity: l.quantity })),
        }),
      });
      const data = await readJson(response);
      const number =
        data && typeof data === "object" && "number" in data ? String((data as { number: unknown }).number) : "";
      setOrderNumber(number);
      setBasket([]);
      setDrafts({});
      setEmail("");
      setNote("");
    } catch (error) {
      setOrderError(error instanceof ApiError && error.message ? error.message : FAILED_ORDER);
    } finally {
      setSending(false);
    }
  }

  return (
    <main>
      <h1>Tea shop orders</h1>

      <section>
        <h2>Products</h2>
        <label>
          Search{" "}
          <input
            data-testid="search"
            type="text"
            value={text}
            onInput={(e) => setText(e.currentTarget.value)}
          />
        </label>
        {searching && <p data-testid="searching">Searching...</p>}
        {noResults && <p data-testid="no-results">No products found.</p>}
        {searchFailed && (
          <p>
            <span data-testid="search-error">{FAILED_SEARCH}</span>{" "}
            <button type="button" data-testid="retry" onClick={() => setAttempt((a) => a + 1)}>
              Try again
            </button>
          </p>
        )}
        <ul>
          {results.map((p) => (
            <li key={p.id} data-testid="result">
              <span data-testid="result-name">{p.name}</span>{" "}
              <span data-testid="result-price">{money(p.price)}</span>{" "}
              <span data-testid="result-stock">{`${stock[p.id] ?? p.stock} in stock`}</span>{" "}
              <button
                type="button"
                data-testid="add-to-basket"
                disabled={sending}
                onClick={() => addToBasket(p)}
              >
                Add to basket
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2>Basket</h2>
        <ul>
          {basket.map((l) => {
            const available = stock[l.id];
            const over = available !== undefined && l.quantity > available;
            return (
              <li key={l.id} data-testid="line">
                <span data-testid="line-name">{l.name}</span>{" "}
                <input
                  data-testid="quantity"
                  type="number"
                  min="1"
                  step="1"
                  value={drafts[l.id] ?? String(l.quantity)}
                  disabled={sending}
                  onInput={(e) => setQuantity(l.id, e.currentTarget.value)}
                  onBlur={() => dropDraft(l.id)}
                />{" "}
                <button
                  type="button"
                  data-testid="line-remove"
                  disabled={sending}
                  onClick={() => removeLine(l.id)}
                >
                  Remove
                </button>
                {over && <span data-testid="line-warning"> {`Only ${available} in stock`}</span>}
              </li>
            );
          })}
        </ul>
        <p>
          Total <span data-testid="total">{money(total)}</span>
        </p>
      </section>

      <section>
        <h2>Order</h2>
        <p>
          <label>
            Email{" "}
            <input
              data-testid="email"
              type="email"
              value={email}
              disabled={sending}
              onInput={(e) => setEmail(e.currentTarget.value)}
            />
          </label>
        </p>
        <p>
          <label>
            Note
            <br />
            <textarea
              data-testid="note"
              value={note}
              disabled={sending}
              onInput={(e) => setNote(e.currentTarget.value)}
            />
          </label>
        </p>
        <p>
          <button type="button" data-testid="send" disabled={!canSend} onClick={sendOrder}>
            {sending ? "Sending..." : "Send order"}
          </button>
        </p>
        {orderError && <p data-testid="order-error">{orderError}</p>}
        {orderNumber !== null && (
          <p>
            Order number <span data-testid="order-number">{orderNumber}</span>
          </p>
        )}
      </section>
    </main>
  );
}

render(<App />, document.querySelector("#app")!);
