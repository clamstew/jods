import { action, fetchJson, page, query, state } from "wish";

type Product = { id: string; name: string; price: number; stock: number };
type Line = { id: string; name: string; price: number; quantity: number | null };

const shop = state({ search: "", stock: {} as Record<string, number> });
const order = state({ lines: [] as Line[], email: "", note: "" });

// Asks 200 ms after the last key. `found` always belongs to the text in the field.
const found = query(shop.search.trim(), { wait: 200 }, async (text) => {
  const products = await fetchJson<Product[]>(`/api/products?q=${encodeURIComponent(text)}`);
  for (const { id, stock } of products) shop.stock[id] = stock;
  return products;
});

setInterval(async () => {
  // If this fails, the last numbers stay.
  Object.assign(shop.stock, await fetchJson("/api/stock").catch(() => ({})));
}, 5000);

const send = action(async () => {
  const { number } = await fetchJson<{ number: string }>("/api/orders", {
    method: "POST",
    body: {
      email: order.email.trim(),
      note: order.note,
      lines: order.lines.map(({ id, quantity }) => ({ id, quantity })),
    },
  });
  Object.assign(order, { lines: [], email: "", note: "" });
  return number;
});

const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;
const total = () => order.lines.reduce((sum, line) => sum + line.price * (line.quantity ?? 0), 0);

function addToBasket({ id, name, price }: Product) {
  const line = order.lines.find((line) => line.id === id);
  if (line) line.quantity++;
  else order.lines.push({ id, name, price, quantity: 1 });
}

const Search = () => (
  <>
    <h2>Products</h2>
    <input type="search" aria-label="Search" data-testid="search" bind={shop.search} />
    {found.busy && <p data-testid="searching">Searching…</p>}
    {found.error && (
      <p data-testid="search-error">
        The search failed.
        <button data-testid="retry" onClick={found.retry}>Try again</button>
      </p>
    )}
    {found.data?.length === 0 && <p data-testid="no-results">Nothing found</p>}
    <ul>
      {found.data?.map((product) => (
        <li data-testid="result">
          <span data-testid="result-name">{product.name}</span>
          <span data-testid="result-price">{money(product.price)}</span>
          <span data-testid="result-stock">{shop.stock[product.id]} in stock</span>
          <button data-testid="add-to-basket" onClick={() => addToBasket(product)}>Add</button>
        </li>
      ))}
    </ul>
  </>
);

const Basket = () => (
  <ul>
    {order.lines.map((line) => (
      <li data-testid="line">
        <span data-testid="line-name">{line.name}</span>
        <input
          type="number"
          min="1"
          required
          aria-label="Quantity"
          data-testid="quantity"
          bind={line.quantity}
        />
        <button type="button" data-testid="line-remove" onClick={() => order.lines.remove(line)}>
          Remove
        </button>
        {line.quantity > shop.stock[line.id] && (
          <strong data-testid="line-warning">Only {shop.stock[line.id]} in stock</strong>
        )}
      </li>
    ))}
  </ul>
);

page(() => (
  <>
    <h1>Tea shop</h1>
    <Search />
    <h2>Order</h2>
    <form onSubmit={send}>
      <Basket />
      <p>
        Total: <span data-testid="total">{money(total())}</span>
      </p>
      <input type="email" aria-label="Email" data-testid="email" bind={order.email} />
      <textarea aria-label="Note" data-testid="note" bind={order.note} />
      <button data-testid="send" disabled={send.busy || !order.email.trim() || !order.lines.length}>
        Send order
      </button>
      {send.error && (
        <p data-testid="order-error">
          {send.error.body?.error ?? "The order could not be sent. Please try again."}
        </p>
      )}
      {send.data && (
        <p>
          Order <b data-testid="order-number">{send.data}</b> is sent
        </p>
      )}
    </form>
  </>
));
