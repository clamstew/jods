// Correct, but built in another way than orders/: form actions, fields that React does not
// control, a debounce close to the limit, a timer that starts again after each answer,
// a table and a <dialog>-free layout where messages stay in the page and are only hidden.
import { startTransition, useActionState, useDeferredValue, useEffect, useReducer, useRef, useState } from "react";
import { createRoot } from "react-dom/client";

type Product = { id: string; name: string; price: number; stock: number };
type Basket = Map<string, { product: Product; quantity: string }>;
type Change = { type: "add"; product: Product } | { type: "set"; id: string; quantity: string } | { type: "remove"; id: string } | { type: "clear" };
type Found = { q: string; products?: Product[]; failed?: boolean };

function change(old: Basket, action: Change): Basket {
  const basket = new Map(old);
  if (action.type === "clear") basket.clear();
  else if (action.type === "remove") basket.delete(action.id);
  else if (action.type === "set") basket.set(action.id, { ...basket.get(action.id)!, quantity: action.quantity });
  else {
    const { product } = action;
    basket.set(product.id, { product, quantity: String(Number(basket.get(product.id)?.quantity ?? 0) + 1) });
  }
  return basket;
}

const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", useGrouping: false });

function useStock() {
  const [stock, setStock] = useState<Record<string, number>>({});
  useEffect(() => {
    let timer = 0;
    let over = false;
    const ask = () => {
      fetch("/api/stock")
        .then((answer) => (answer.ok ? answer.json() : Promise.reject()))
        .then((next) => over || startTransition(() => setStock(next)))
        .catch(() => {})
        .finally(() => over || (timer = window.setTimeout(ask, 5000)));
    };
    timer = window.setTimeout(ask, 5000);
    return () => {
      over = true;
      clearTimeout(timer);
    };
  }, []);
  return stock;
}

function useSearch(q: string) {
  const [found, setFound] = useState<Found>({ q: "" });
  const [tries, again] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    if (!q) return;
    let old = false;
    const timer = setTimeout(async () => {
      let next: Found;
      try {
        const answer = await fetch("/api/products?" + new URLSearchParams({ q, page: "1" }));
        next = answer.ok ? { q, products: await answer.json() } : { q, failed: true };
      } catch {
        next = { q, failed: true };
      }
      if (!old) setFound(next);
    }, 400);
    return () => {
      old = true;
      clearTimeout(timer);
    };
  }, [q, tries]);
  const current: Found = q && found.q === q ? found : { q };
  return {
    ...current,
    again: () => {
      setFound({ q: "" });
      again();
    },
  };
}

function App() {
  const [text, setText] = useState("");
  const { products, failed, again } = useSearch(text.trim());
  const stock = useDeferredValue(useStock());
  const [basket, dispatch] = useReducer(change, new Map());
  const [hasEmail, setHasEmail] = useState(false);
  const form = useRef<HTMLFormElement>(null);

  const lines = [...basket.values()];
  const total = lines.reduce((sum, { product, quantity }) => sum + product.price * (Number(quantity) || 0), 0);
  const inStock = (product: Product) => stock[product.id] ?? product.stock;

  const [sent, send, sending] = useActionState(
    async (_: { number?: string; error?: string }, _data: FormData): Promise<{ number?: string; error?: string }> => {
      const fields = form.current!.elements as unknown as { email: HTMLInputElement; note: HTMLTextAreaElement };
      try {
        const answer = await fetch("/api/orders", {
          method: "POST",
          body: JSON.stringify({
            lines: lines.map(({ product, quantity }) => ({ quantity: Number(quantity), id: product.id })),
            note: fields.note.value,
            email: fields.email.value,
          }),
        });
        const body = await answer.json().catch(() => ({}));
        if (!answer.ok) return { error: body.error || `The server said ${answer.status}` };
        fields.email.value = fields.note.value = "";
        startTransition(() => {
          dispatch({ type: "clear" });
          setHasEmail(false);
        });
        return { number: body.number };
      } catch {
        return { error: "No connection to the server" };
      }
    },
    {}
  );
  const ready = hasEmail && lines.length > 0 && lines.every(({ quantity }) => Number(quantity) > 0) && !sending;

  return (
    <>
      <input data-testid="search" placeholder="Search" value={text} onChange={(e) => setText(e.target.value)} />
      <div role="status">
        <i data-testid="searching" hidden={!text.trim() || !!products || failed}>…</i>
        <i data-testid="no-results" hidden={products?.length !== 0}>Nothing</i>
      </div>
      <div role="alert" data-testid="search-error" hidden={!failed}>That did not work</div>
      <button data-testid="retry" hidden={!failed} onClick={again}>Again</button>
      <table>
        <tbody>
          {products?.map((product) => (
            <tr key={product.id} data-testid="result">
              <td data-testid="result-name">{product.name}</td>
              <td data-testid="result-price">{dollars.format(product.price / 100)}</td>
              <td data-testid="result-stock">{`${inStock(product)} in stock`}</td>
              <td>
                <button data-testid="add-to-basket" onClick={() => dispatch({ type: "add", product })}>+</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <ol>
        {lines.map(({ product, quantity }) => (
          <li key={product.id} data-testid="line">
            <input
              type="number"
              data-testid="quantity"
              value={quantity}
              onChange={(e) => dispatch({ type: "set", id: product.id, quantity: e.target.value })}
            />
            <span data-testid="line-name">{product.name}</span>
            <em data-testid="line-warning" hidden={Number(quantity) <= inStock(product)}>Not so many there</em>
            <a href="#remove" role="button" data-testid="line-remove" onClick={(e) => { e.preventDefault(); dispatch({ type: "remove", id: product.id }); }}>×</a>
          </li>
        ))}
      </ol>
      <output data-testid="total">{dollars.format(total / 100)}</output>
      <form
        ref={form}
        onSubmit={(e) => {
          // Not action={send}: React would empty the fields after a failed order too.
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          if (ready) startTransition(() => send(data));
        }}
      >
        <input name="email" data-testid="email" onInput={(e) => setHasEmail(e.currentTarget.value.trim() !== "")} />
        <textarea name="note" data-testid="note" />
        <button data-testid="send" disabled={!ready}>{sending ? "Sending" : "Send"}</button>
      </form>
      <p data-testid="order-error" hidden={!sent.error || sending}>{sent.error}</p>
      <p data-testid="order-number" hidden={!sent.number || sending}>Thank you! Your number: {sent.number}</p>
    </>
  );
}

createRoot(document.getElementById("app")!).render(<App />);
