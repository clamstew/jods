import { action, fetchJson, mount, query, remove, state } from "back";

type Product = { id: string; name: string; price: number; stock: number };
type Line = { id: string; name: string; price: number; quantity: number | null };

const shop = state({ search: "", stock: {} as Record<string, number> });
const order = state({ lines: [] as Line[], email: "", note: "" });

/** The products for the text in the field, asked 200 ms after the last key. */
const found = query(
  () => shop.search.trim(),
  async (text, signal) => {
    const url = `/api/products?q=${encodeURIComponent(text)}`;
    const products = await fetchJson<Product[]>(url, { signal });
    for (const { id, stock } of products) shop.stock[id] = stock;
    return products;
  },
  { wait: 200 }
);

setInterval(async () => {
  // When this fails, the last numbers stay.
  Object.assign(shop.stock, await fetchJson("/api/stock").catch(() => null));
}, 5000);

const sending = action(async () => {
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

const total = () => order.lines.reduce((sum, line) => sum + line.price * (line.quantity ?? 0), 0);

const canSend = () =>
  !sending.busy &&
  order.email.trim() !== "" &&
  order.lines.length > 0 &&
  order.lines.every((line) => (line.quantity ?? 0) > 0);

function addToBasket({ id, name, price }: Product) {
  const line = order.lines.find((line) => line.id === id);
  if (line) line.quantity = (line.quantity ?? 0) + 1;
  else order.lines.push({ id, name, price, quantity: 1 });
}

const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;

const Search = () => (
  <>
    <h2>Products</h2>
    <input type="search" aria-label="Search" data-testid="search" bind={() => shop.search} />
    {found.busy && <p data-testid="searching">Searching…</p>}
    {found.error && (
      <p data-testid="search-error">
        The search failed.
        <button data-testid="retry" onClick={found.reload}>
          Try again
        </button>
      </p>
    )}
    {found.data?.length === 0 && <p data-testid="no-results">Nothing found</p>}
    <ul>
      {found.data?.map((product) => (
        <li key={product.id} data-testid="result">
          <span data-testid="result-name">{product.name}</span>
          <span data-testid="result-price">{money(product.price)}</span>
          <span data-testid="result-stock">{shop.stock[product.id]} in stock</span>
          <button data-testid="add-to-basket" onClick={() => addToBasket(product)}>
            Add
          </button>
        </li>
      ))}
    </ul>
  </>
);

const BasketLine = ({ line }: { line: Line }) => (
  <li data-testid="line">
    <span data-testid="line-name">{line.name}</span>
    <input
      type="number"
      min="1"
      aria-label="Quantity"
      data-testid="quantity"
      bind={() => line.quantity}
    />
    <button type="button" data-testid="line-remove" onClick={() => remove(order.lines, line)}>
      Remove
    </button>
    {(line.quantity ?? 0) > shop.stock[line.id] && (
      <strong data-testid="line-warning">Only {shop.stock[line.id]} in stock</strong>
    )}
  </li>
);

const OrderForm = () => (
  <>
    <h2>Order</h2>
    <form onSubmit={sending.run}>
      <ul>
        {order.lines.map((line) => (
          <BasketLine key={line.id} line={line} />
        ))}
      </ul>
      <p>
        Total: <span data-testid="total">{money(total())}</span>
      </p>
      <input type="email" aria-label="Email" data-testid="email" bind={() => order.email} />
      <textarea aria-label="Note" data-testid="note" bind={() => order.note} />
      <button data-testid="send" disabled={!canSend()}>
        Send order
      </button>
      {sending.error && (
        <p data-testid="order-error">
          {sending.error.body?.error ?? "The server has a problem. Please try again."}
        </p>
      )}
      {sending.data && (
        <p>
          Order <b data-testid="order-number">{sending.data}</b> is sent
        </p>
      )}
    </form>
  </>
);

mount("#app", () => (
  <>
    <h1>Tea shop</h1>
    <Search />
    <OrderForm />
  </>
));
