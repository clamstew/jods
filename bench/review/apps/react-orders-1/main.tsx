import { StrictMode, useEffect, useRef, useState, type FormEvent } from "react";
import { createRoot } from "react-dom/client";

type Product = { id: string; name: string; price: number; stock: number };
type Line = { id: string; name: string; price: number; qty: string };
type Search = { q: string; status: "loading" | "done" | "error"; items: Product[] };

const PAGE_SIZE = 20; // the server answers at most 20 products per page
const MAX_PAGES = 50; // safety limit for the paging loop
const DEBOUNCE_MS = 300; // the search starts at the latest half a second after the last key
const STOCK_MS = 5000;
const ORDER_FAILED = "The order could not be sent. Please try again.";

// Cents to text, for example 350 -> "$3.50"
function money(cents: number) {
  const c = Math.round(cents);
  return `$${Math.floor(c / 100)}.${String(c % 100).padStart(2, "0")}`;
}

// A whole number of at least 1, or null when the text is not one
function parseQty(text: string): number | null {
  const n = Number(text);
  return Number.isInteger(n) && n >= 1 ? n : null;
}

// Reads every page of the search for q
async function findProducts(q: string, signal: AbortSignal): Promise<Product[]> {
  const found: Product[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const res = await fetch(`/api/products?q=${encodeURIComponent(q)}&page=${page}`, { signal });
    if (!res.ok) throw new Error(`Search failed with ${res.status}`);
    const batch: unknown = await res.json();
    if (!Array.isArray(batch)) throw new Error("Unexpected answer");
    found.push(...(batch as Product[]));
    if (batch.length < PAGE_SIZE) break;
  }
  return found;
}

// Reads the answer of /api/stock, keeping only the numbers
function readStock(data: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (typeof data === "object" && data !== null) {
    for (const [id, n] of Object.entries(data)) {
      if (typeof n === "number") out[id] = n;
    }
  }
  return out;
}

function App() {
  // Search
  const [text, setText] = useState("");
  const q = text.trim();
  const [debounced, setDebounced] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [search, setSearch] = useState<Search>({ q: "", status: "done", items: [] });

  // Stock, by product id
  const [stock, setStock] = useState<Record<string, number>>({});

  // Basket and order
  const [lines, setLines] = useState<Line[]>([]);
  const [email, setEmail] = useState("");
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);
  const sendingRef = useRef(false);
  const [orderError, setOrderError] = useState("");
  const [orderNumber, setOrderNumber] = useState("");

  // Wait for the user to stop typing before the search starts
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(q), DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [q]);

  // Search for the debounced text. An older search is cancelled when the text changes.
  useEffect(() => {
    if (debounced === "") return;
    const controller = new AbortController();
    setSearch({ q: debounced, status: "loading", items: [] });
    findProducts(debounced, controller.signal).then(
      (items) => {
        if (controller.signal.aborted) return;
        const fromSearch: Record<string, number> = {};
        for (const p of items) fromSearch[p.id] = p.stock;
        setStock((s) => ({ ...s, ...fromSearch }));
        setSearch({ q: debounced, status: "done", items });
      },
      () => {
        if (!controller.signal.aborted) setSearch({ q: debounced, status: "error", items: [] });
      }
    );
    return () => controller.abort();
  }, [debounced, attempt]);

  // Stock every 5 seconds. A failed try keeps the last numbers and tries again later.
  useEffect(() => {
    let stopped = false;
    let timer = 0;
    let controller: AbortController | undefined;
    const poll = async () => {
      controller = new AbortController();
      try {
        const res = await fetch("/api/stock", { signal: controller.signal });
        if (!res.ok) throw new Error("Stock failed");
        const data: unknown = await res.json();
        if (!stopped) setStock((s) => ({ ...s, ...readStock(data) }));
      } catch {
        // keep the last numbers
      }
      if (!stopped) timer = window.setTimeout(poll, STOCK_MS);
    };
    poll();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      controller?.abort();
    };
  }, []);

  // The results only show when they belong to the text in the field
  const shown = q !== "" && search.q === q ? search : null;

  const total = lines.reduce((sum, l) => sum + l.price * (parseQty(l.qty) ?? 0), 0);
  const canSend =
    !sending &&
    lines.length > 0 &&
    lines.every((l) => parseQty(l.qty) !== null) &&
    email.trim() !== "";

  function addToBasket(p: Product) {
    setLines((ls) => {
      if (!ls.some((l) => l.id === p.id)) {
        return [...ls, { id: p.id, name: p.name, price: p.price, qty: "1" }];
      }
      return ls.map((l) =>
        l.id === p.id ? { ...l, qty: String((parseQty(l.qty) ?? 0) + 1) } : l
      );
    });
  }

  function setQty(id: string, qty: string) {
    setLines((ls) => ls.map((l) => (l.id === id ? { ...l, qty } : l)));
  }

  function removeLine(id: string) {
    setLines((ls) => ls.filter((l) => l.id !== id));
  }

  async function sendOrder(event: FormEvent) {
    event.preventDefault();
    if (!canSend || sendingRef.current) return;
    sendingRef.current = true;
    setSending(true);
    setOrderError("");

    const order = {
      email: email.trim(),
      note: note.trim(),
      lines: lines.map((l) => ({ id: l.id, quantity: parseQty(l.qty) })),
    };
    let message = "";
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(order),
      });
      const data: unknown = await res.json().catch(() => null);
      const body = typeof data === "object" && data !== null ? (data as Record<string, unknown>) : {};
      if (res.ok && typeof body.number === "string") {
        setOrderNumber(body.number);
        setLines([]);
        setEmail("");
        setNote("");
      } else {
        message = typeof body.error === "string" && body.error !== "" ? body.error : ORDER_FAILED;
      }
    } catch {
      message = ORDER_FAILED;
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
    if (message) setOrderError(message);
  }

  return (
    <main>
      <h1>Tea shop orders</h1>

      <section>
        <h2>Products</h2>
        <input
          data-testid="search"
          placeholder="Search products"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />

        {shown?.status === "loading" && <p data-testid="searching">Searching…</p>}
        {shown?.status === "error" && (
          <>
            <p data-testid="search-error">The search failed.</p>
            <button type="button" data-testid="retry" onClick={() => setAttempt((a) => a + 1)}>
              Try again
            </button>
          </>
        )}
        {shown?.status === "done" && shown.items.length === 0 && (
          <p data-testid="no-results">No products found.</p>
        )}
        {shown?.status === "done" && shown.items.length > 0 && (
          <ul>
            {shown.items.map((p) => (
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
        )}
      </section>

      <section>
        <h2>Basket</h2>
        {lines.length === 0 && <p>The basket is empty.</p>}
        <ul>
          {lines.map((l) => {
            const n = parseQty(l.qty);
            const s = stock[l.id];
            return (
              <li key={l.id} data-testid="line">
                <span data-testid="line-name">{l.name}</span>{" "}
                <input
                  type="number"
                  min="1"
                  data-testid="quantity"
                  value={l.qty}
                  disabled={sending}
                  onChange={(e) => setQty(l.id, e.target.value)}
                />{" "}
                <button
                  type="button"
                  data-testid="line-remove"
                  disabled={sending}
                  onClick={() => removeLine(l.id)}
                >
                  Remove
                </button>
                {n !== null && s !== undefined && n > s && (
                  <span data-testid="line-warning" className="warning">
                    {`Only ${s} in stock`}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
        <p>
          Total <span data-testid="total">{money(total)}</span>
        </p>
      </section>

      <form onSubmit={sendOrder}>
        <h2>Send the order</h2>
        <label>
          Email
          <input
            type="email"
            data-testid="email"
            value={email}
            disabled={sending}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label>
          Note
          <textarea
            data-testid="note"
            value={note}
            disabled={sending}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
        <button type="submit" data-testid="send" disabled={!canSend}>
          {sending ? "Sending…" : "Send order"}
        </button>
        {orderError && <p data-testid="order-error" className="warning">{orderError}</p>}
        {orderNumber && (
          <p>
            Order number <span data-testid="order-number">{orderNumber}</span>
          </p>
        )}
      </form>
    </main>
  );
}

createRoot(document.querySelector("#app")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
