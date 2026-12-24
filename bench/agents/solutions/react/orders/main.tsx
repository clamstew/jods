import { useEffect, useRef, useState, type FormEvent } from "react";
import { createRoot } from "react-dom/client";

type Product = { id: string; name: string; price: number; stock: number };
type Line = { id: string; name: string; price: number; quantity: number };
type Stock = Record<string, number>;

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, options);
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.error ?? "The server has a problem. Please try again.");
  }
  return response.json();
}

const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;

type SearchProps = { stock: Stock; onStock: (stock: Stock) => void; onAdd: (product: Product) => void };

function Search({ stock, onStock, onAdd }: SearchProps) {
  const [text, setText] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [results, setResults] = useState<Product[] | null>(null);
  const [state, setState] = useState<"idle" | "searching" | "failed">("idle");
  const q = text.trim();

  useEffect(() => {
    if (!q) {
      setResults(null);
      setState("idle");
      return;
    }
    setState("searching");
    const controller = new AbortController();
    const { signal } = controller;
    const timer = setTimeout(async () => {
      try {
        const found = await request<Product[]>(`/api/products?q=${encodeURIComponent(q)}`, { signal });
        if (signal.aborted) return;
        setResults(found);
        onStock(Object.fromEntries(found.map((product) => [product.id, product.stock])));
        setState("idle");
      } catch {
        if (signal.aborted) return;
        setResults(null);
        setState("failed");
      }
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q, attempt]);

  return (
    <section>
      <h2>Products</h2>
      <input
        type="search"
        aria-label="Search"
        data-testid="search"
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      {state === "searching" && <p data-testid="searching">Searching…</p>}
      {state === "failed" && (
        <p data-testid="search-error">
          The search failed.
          <button data-testid="retry" onClick={() => setAttempt(attempt + 1)}>Try again</button>
        </p>
      )}
      {results?.length === 0 && <p data-testid="no-results">Nothing found</p>}
      <ul>
        {results?.map((product) => (
          <li key={product.id} data-testid="result">
            <span data-testid="result-name">{product.name}</span>{" "}
            <span data-testid="result-price">{money(product.price)}</span>{" "}
            <span data-testid="result-stock">{stock[product.id]} in stock</span>
            <button data-testid="add-to-basket" onClick={() => onAdd(product)}>Add</button>
          </li>
        ))}
      </ul>
    </section>
  );
}

type LineProps = {
  line: Line;
  stock?: number;
  onQuantity: (quantity: number) => void;
  onRemove: () => void;
};

function BasketLine({ line, stock = Infinity, onQuantity, onRemove }: LineProps) {
  // What is in the field, also when it is not a number at the moment.
  const [text, setText] = useState<string | null>(null);
  return (
    <li data-testid="line">
      <span data-testid="line-name">{line.name}</span>
      <input
        type="number"
        min="1"
        aria-label="Quantity"
        data-testid="quantity"
        value={text ?? line.quantity}
        onChange={(event) => {
          setText(event.target.value);
          onQuantity(Math.max(0, Math.floor(Number(event.target.value))));
        }}
        onBlur={() => setText(null)}
      />
      <button type="button" data-testid="line-remove" onClick={onRemove}>Remove</button>
      {line.quantity > stock && <strong data-testid="line-warning">Only {stock} in stock</strong>}
    </li>
  );
}

function App() {
  const [stock, setStock] = useState<Stock>({});
  const [lines, setLines] = useState<Line[]>([]);
  const [email, setEmail] = useState("");
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [number, setNumber] = useState("");
  const busy = useRef(false); // two clicks can come before the page is drawn again

  const addStock = (more: Stock) => setStock((stock) => ({ ...stock, ...more }));

  useEffect(() => {
    const timer = setInterval(async () => {
      try {
        addStock(await request<Stock>("/api/stock"));
      } catch {
        // Keep the last numbers and ask again next time.
      }
    }, 5000);
    return () => clearInterval(timer);
  }, []);

  const total = lines.reduce((sum, line) => sum + line.price * line.quantity, 0);
  const canSend =
    !sending && email.trim() !== "" && lines.length > 0 && lines.every((line) => line.quantity > 0);

  function setQuantity(id: string, quantity: number) {
    setLines(lines.map((line) => (line.id === id ? { ...line, quantity } : line)));
  }

  function add({ id, name, price }: Product) {
    const line = lines.find((line) => line.id === id);
    if (line) setQuantity(id, line.quantity + 1);
    else setLines([...lines, { id, name, price, quantity: 1 }]);
  }

  async function send(event: FormEvent) {
    event.preventDefault();
    if (!canSend || busy.current) return;
    busy.current = true;
    setSending(true);
    setError("");
    setNumber("");
    try {
      const answer = await request<{ number: string }>("/api/orders", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          note,
          lines: lines.map(({ id, quantity }) => ({ id, quantity })),
        }),
      });
      setNumber(answer.number);
      setLines([]);
      setEmail("");
      setNote("");
    } catch (error) {
      setError((error as Error).message);
    }
    busy.current = false;
    setSending(false);
  }

  return (
    <main>
      <h1>Tea shop</h1>
      <Search stock={stock} onStock={addStock} onAdd={add} />
      <form onSubmit={send}>
        <h2>Order</h2>
        <ul>
          {lines.map((line) => (
            <BasketLine
              key={line.id}
              line={line}
              stock={stock[line.id]}
              onQuantity={(quantity) => setQuantity(line.id, quantity)}
              onRemove={() => setLines(lines.filter((other) => other.id !== line.id))}
            />
          ))}
        </ul>
        <p>Total: <span data-testid="total">{money(total)}</span></p>
        <input
          type="email"
          aria-label="Email"
          data-testid="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <textarea
          aria-label="Note"
          data-testid="note"
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
        <button data-testid="send" disabled={!canSend}>Send order</button>
        {error && <p data-testid="order-error">{error}</p>}
        {number && <p>Order <b data-testid="order-number">{number}</b> is sent</p>}
      </form>
    </main>
  );
}

createRoot(document.querySelector("#app")!).render(<App />);
