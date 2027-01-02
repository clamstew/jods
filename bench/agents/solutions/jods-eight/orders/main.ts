import { define, html, listOf, store } from "jods/web";
import { action, ask, type AskError } from "jods/ask";

type Product = { id: string; name: string; price: number; stock: number };

const shop = store({
  search: "",
  basket: listOf({ name: "", price: 0, quantity: 1 }),
  email: "",
  note: "",
  number: "",
});
const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;

const stock = ask((get) => get<Record<string, number>>("/api/stock"), { every: 5000 });

const found = ask(async (get) => {
  const text = shop.search.trim();
  if (!text) return;
  await get.wait(300);
  const all: Product[] = [];
  for (let page = 1; ; page++) {
    const products = await get<Product[]>(`/api/products?q=${encodeURIComponent(text)}&page=${page}`);
    all.push(...products);
    if (products.length < 20) return all;
  }
});

const send = action(async (post) => {
  const lines = shop.basket.map(({ id, quantity }) => ({ id, quantity }));
  const { number } = await post<{ number: string }>("/api/orders", { json: { email: shop.email.trim(), note: shop.note, lines } });
  Object.assign(shop, { basket: [], email: "", note: "", number });
  stock.again();
});

function add({ id, name, price }: Product) {
  const line = shop.basket.find((line) => line.id === id);
  if (line) line.quantity++;
  else shop.basket.push({ id, name, price });
}

const product = (item: Product) => html`
  <li key=${item.id} data-testid="result">
    <span data-testid="result-name">${item.name}</span>
    <span data-testid="result-price">${money(item.price)}</span>
    <span data-testid="result-stock">${stock.value?.[item.id] ?? item.stock} in stock</span>
    <button data-testid="add-to-basket" ?disabled=${send.busy} @click=${() => add(item)}>Add</button>
  </li>`;

const line = (item: (typeof shop.basket)[number]) => html`
  <li key=${item.id} data-testid="line">
    <span data-testid="line-name">${item.name}</span>
    <input
      type="number" min="1" aria-label="Quantity" data-testid="quantity" ?disabled=${send.busy}
      .value=${item.quantity}
      @input=${(event) => event.target.valueAsNumber >= 1 && (item.quantity = Math.floor(event.target.valueAsNumber))}
      @change=${(event) => (event.target.value = item.quantity)}
    />
    <button data-testid="line-remove" ?disabled=${send.busy} @click=${() => (shop.basket = shop.basket.filter((other) => other !== item))}>Remove</button>
    ${item.quantity > (stock.value?.[item.id] ?? Infinity) && html`<span data-testid="line-warning">Only ${stock.value![item.id]} in stock</span>`}
  </li>`;

define("tea-shop", () => html`
  <h1>Tea shop orders</h1>
  <input placeholder="Search products" aria-label="Search products" data-testid="search" .value=${shop.search} @input=${(event) => (shop.search = event.target.value)} />
  ${found.busy
    ? html`<p data-testid="searching">Searching</p>`
    : found.error
      ? html`<p data-testid="search-error">The search failed.</p> <button data-testid="retry" @click=${() => found.again()}>Try again</button>`
      : found.value?.length === 0
        ? html`<p data-testid="no-results">Nothing found.</p>`
        : html`<ul>${found.value?.map(product)}</ul>`}
  <h2>Basket</h2>
  <ul>${shop.basket.map(line)}</ul>
  <p>Total: <span data-testid="total">${money(shop.basket.reduce((sum, item) => sum + item.price * item.quantity, 0))}</span></p>
  <input placeholder="Email" aria-label="Email" data-testid="email" ?disabled=${send.busy} .value=${shop.email} @input=${(event) => (shop.email = event.target.value)} />
  <textarea placeholder="Note" aria-label="Note" data-testid="note" ?disabled=${send.busy} .value=${shop.note} @input=${(event) => (shop.note = event.target.value)}></textarea>
  <button data-testid="send" ?disabled=${send.busy || !shop.basket.length || !shop.email.trim()} @click=${() => send()}>Send order</button>
  ${send.error && html`<p data-testid="order-error">${(send.error as AskError).data?.error ?? "The order could not be sent. Try again."}</p>`}
  ${shop.number && html`<p>Order number: <span data-testid="order-number">${shop.number}</span></p>`}
`);

document.querySelector("#app")!.append(document.createElement("tea-shop"));
