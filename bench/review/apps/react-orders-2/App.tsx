import { type FormEvent, useEffect, useReducer, useState } from "react";

type Product = { id: string; name: string; price: number; stock: number };

// A basket line. The quantity is kept as the text in the field, so the user can clear it and type.
type Line = { id: string; name: string; price: number; quantity: string };

// The search result for one text. It is only shown while the field still holds that text.
type Search =
  | { query: string; status: "loading" }
  | { query: string; status: "done"; products: Product[] }
  | { query: string; status: "error" };

const SEARCH_DELAY = 500;
const STOCK_EVERY = 5000;
const ORDER_FAILED = "The order could not be sent. Please try again.";

function money(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

// A whole number of at least 1, or null when the text is not one.
function parseQuantity(text: string): number | null {
  const n = Number(text);
  return Number.isInteger(n) && n >= 1 ? n : null;
}

function isStock(data: unknown): data is Record<string, number> {
  return (
    typeof data === "object" &&
    data !== null &&
    Object.values(data).every((n) => typeof n === "number")
  );
}

function orderNumberOf(data: unknown): string | null {
  if (typeof data === "object" && data !== null && "number" in data) {
    const number = data.number;
    if (typeof number === "string" && number !== "") return number;
  }
  return null;
}

async function errorMessageOf(res: Response): Promise<string> {
  const data: unknown = await res.json().catch(() => null);
  if (typeof data === "object" && data !== null && "error" in data) {
    const message = data.error;
    if (typeof message === "string" && message !== "") return message;
  }
  return ORDER_FAILED;
}

type BasketAction =
  | { type: "add"; product: Product }
  | { type: "quantity"; id: string; quantity: string }
  | { type: "remove"; id: string }
  | { type: "clear" };

function basketReducer(lines: Line[], action: BasketAction): Line[] {
  switch (action.type) {
    case "add": {
      const { product } = action;
      if (!lines.some((line) => line.id === product.id)) {
        return [...lines, { id: product.id, name: product.name, price: product.price, quantity: "1" }];
      }
      return lines.map((line) =>
        line.id === product.id
          ? { ...line, quantity: String((parseQuantity(line.quantity) ?? 0) + 1) }
          : line
      );
    }
    case "quantity":
      return lines.map((line) =>
        line.id === action.id ? { ...line, quantity: action.quantity } : line
      );
    case "remove":
      return lines.filter((line) => line.id !== action.id);
    case "clear":
      return [];
  }
}

export default function App() {
  // Search
  const [text, setText] = useState("");
  const query = text.trim();
  const [debounced, setDebounced] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [search, setSearch] = useState<Search | null>(null);
  const [catalog, setCatalog] = useState<Partial<Record<string, Product>>>({});

  // Stock, as last received from the server
  const [stockMap, setStockMap] = useState<Record<string, number>>({});

  // Basket and order
  const [lines, dispatch] = useReducer(basketReducer, []);
  const [email, setEmail] = useState("");
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [orderNumber, setOrderNumber] = useState<string | null>(null);

  // Wait for the user to stop typing before searching
  useEffect(() => {
    const timer = window.setTimeout(
      () => setDebounced(query),
      query === "" ? 0 : SEARCH_DELAY
    );
    return () => window.clearTimeout(timer);
  }, [query]);

  // Run the search for the debounced text
  useEffect(() => {
    if (debounced === "") {
      setSearch(null);
      return;
    }
    let ignore = false;
    const controller = new AbortController();
    setSearch({ query: debounced, status: "loading" });

    async function run() {
      try {
        const res = await fetch(`/api/products?q=${encodeURIComponent(debounced)}`, {
          signal: controller.signal,
        });
        if (!res.ok) throw new Error("search failed");
        const data: unknown = await res.json();
        if (!Array.isArray(data)) throw new Error("bad answer");
        const products = data as Product[];
        if (ignore) return;
        setCatalog((old) => ({
          ...old,
          ...Object.fromEntries(products.map((p): [string, Product] => [p.id, p])),
        }));
        setSearch({ query: debounced, status: "done", products });
      } catch {
        if (!ignore) setSearch({ query: debounced, status: "error" });
      }
    }
    void run();

    return () => {
      ignore = true;
      controller.abort();
    };
  }, [debounced, attempt]);

  // Keep the stock numbers up to date. After a failure, keep the last ones and ask again later.
  useEffect(() => {
    let stopped = false;
    let timer: number | undefined;
    let controller: AbortController | undefined;

    const poll = async () => {
      controller = new AbortController();
      try {
        const res = await fetch("/api/stock", { signal: controller.signal });
        const data: unknown = res.ok ? await res.json() : null;
        if (!stopped && isStock(data)) setStockMap(data);
      } catch {
        // keep the last numbers
      }
      if (!stopped) timer = window.setTimeout(poll, STOCK_EVERY);
    };
    void poll();

    return () => {
      stopped = true;
      window.clearTimeout(timer);
      controller?.abort();
    };
  }, []);

  const current = search && search.query === query ? search : null;
  const products = current?.status === "done" ? current.products : [];
  const stockOf = (id: string): number | undefined => stockMap[id] ?? catalog[id]?.stock;

  const total = lines.reduce(
    (sum, line) => sum + line.price * (parseQuantity(line.quantity) ?? 0),
    0
  );
  const canSend = lines.length > 0 && email.trim() !== "" && !sending;

  async function sendOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSend) return;

    const order: { id: string; quantity: number }[] = [];
    for (const line of lines) {
      const quantity = parseQuantity(line.quantity);
      if (quantity === null) {
        setOrderError("Each quantity must be a whole number, at least 1.");
        return;
      }
      order.push({ id: line.id, quantity });
    }

    setOrderError(null);
    setSending(true);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: email.trim(), note, lines: order }),
      });
      if (!res.ok) {
        setOrderError(await errorMessageOf(res));
        return;
      }
      // The order is taken, so the form is cleared. The fields are disabled while sending,
      // so nothing typed in the meantime can be lost here.
      const data: unknown = await res.json().catch(() => null);
      dispatch({ type: "clear" });
      setEmail("");
      setNote("");
      setOrderNumber(orderNumberOf(data));
    } catch {
      setOrderError(ORDER_FAILED);
    } finally {
      setSending(false);
    }
  }

  return (
    <main>
      <h1>Tea shop orders</h1>

      <section>
        <h2>Search</h2>
        <input
          data-testid="search"
          type="text"
          placeholder="Search products"
          value={text}
          onChange={(event) => setText(event.target.value)}
        />

        {current?.status === "loading" && <p data-testid="searching">Searching…</p>}

        {current?.status === "error" && (
          <div data-testid="search-error">
            <p>The search failed.</p>
            <button
              data-testid="retry"
              type="button"
              onClick={() => setAttempt((a) => a + 1)}
            >
              Try again
            </button>
          </div>
        )}

        {current?.status === "done" && products.length === 0 && (
          <p data-testid="no-results">No products found.</p>
        )}

        <ul>
          {products.map((product) => (
            <li key={product.id} data-testid="result">
              <span data-testid="result-name">{product.name}</span>{" "}
              <span data-testid="result-price">{money(product.price)}</span>{" "}
              <span data-testid="result-stock">{`${stockOf(product.id) ?? product.stock} in stock`}</span>{" "}
              <button
                data-testid="add-to-basket"
                type="button"
                disabled={sending}
                onClick={() => dispatch({ type: "add", product })}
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
          {lines.map((line) => {
            const quantity = parseQuantity(line.quantity);
            const stock = stockOf(line.id);
            const tooMany = quantity !== null && stock !== undefined && quantity > stock;
            return (
              <li key={line.id} data-testid="line">
                <span data-testid="line-name">{line.name}</span>{" "}
                <input
                  data-testid="quantity"
                  type="number"
                  min={1}
                  step={1}
                  value={line.quantity}
                  disabled={sending}
                  onChange={(event) =>
                    dispatch({ type: "quantity", id: line.id, quantity: event.target.value })
                  }
                />{" "}
                <button
                  data-testid="line-remove"
                  type="button"
                  disabled={sending}
                  onClick={() => dispatch({ type: "remove", id: line.id })}
                >
                  Remove
                </button>
                {tooMany && (
                  <span data-testid="line-warning"> Only {stock} in stock</span>
                )}
              </li>
            );
          })}
        </ul>
        <p>
          Total: <span data-testid="total">{money(total)}</span>
        </p>
      </section>

      <section>
        <h2>Send the order</h2>
        <form onSubmit={sendOrder} noValidate>
          <p>
            <label>
              Email{" "}
              <input
                data-testid="email"
                type="email"
                value={email}
                disabled={sending}
                onChange={(event) => setEmail(event.target.value)}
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
                onChange={(event) => setNote(event.target.value)}
              />
            </label>
          </p>
          <button data-testid="send" type="submit" disabled={!canSend}>
            {sending ? "Sending…" : "Send order"}
          </button>
        </form>

        {orderError && (
          <p data-testid="order-error" role="alert">
            {orderError}
          </p>
        )}

        {orderNumber && (
          <p>
            Order number: <span data-testid="order-number">{orderNumber}</span>
          </p>
        )}
      </section>
    </main>
  );
}
