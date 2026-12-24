import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import {
  addToBasket, applyCode, canSend, discount, find, getMore, order, search, sending, sendOrder, shop,
  total,
  type Line, type Product,
} from "./state";

const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;
const value = (event: Event) => (event.target as HTMLInputElement).value;

class ProductSearch extends JodsElement {
  result(product: Product) {
    return html`
      <li key=${product.id} data-testid="result">
        <span data-testid="result-name">${product.name}</span>
        <span data-testid="result-price">${money(product.price)}</span>
        <span data-testid="result-stock">${shop.stock[product.id]} in stock</span>
        <button data-testid="add-to-basket" @click=${() => addToBasket(product)}>Add</button>
      </li>
    `;
  }

  render() {
    return html`
      <h2>Products</h2>
      <input
        type="search"
        aria-label="Search"
        data-testid="search"
        .value=${search.text}
        @input=${(event: Event) => find(value(event))}
      />
      ${search.running && html`<p data-testid="searching">Searching…</p>`}
      ${search.failed &&
      html`<p data-testid="search-error">
        The search failed.
        <button data-testid="retry" @click=${() => find()}>Try again</button>
      </p>`}
      ${search.results?.length === 0 && html`<p data-testid="no-results">Nothing found</p>`}
      <ul>
        ${search.results?.map((product) => this.result(product))}
      </ul>
      ${search.moreFailed && html`<p>More products could not be loaded.</p>`}
      ${search.canGetMore &&
      html`<button data-testid="more" ?disabled=${search.loadingMore} @click=${getMore}>More</button>`}
    `;
  }
}
ProductSearch.define("product-search");

class BasketLine extends JodsElement {
  static props = { line: null as Line | null };
  // What is in the field, also when it is not a number at the moment.
  state = store({ text: null as string | null });

  render({ line }: typeof BasketLine.props) {
    if (!line) return null;
    const { state } = this;
    const stock = shop.stock[line.id] ?? Infinity;
    return html`
      <span data-testid="line-name">${line.name}</span>
      <input
        type="number"
        min="1"
        aria-label="Quantity"
        data-testid="quantity"
        .value=${state.text ?? line.quantity}
        @input=${(event: Event) => {
          state.text = value(event);
          line.quantity = Math.max(0, Math.floor(Number(state.text)));
        }}
        @blur=${() => (state.text = null)}
      />
      <button
        type="button"
        data-testid="line-remove"
        @click=${() => (order.lines = order.lines.filter((other) => other.id !== line.id))}
      >
        Remove
      </button>
      ${line.quantity > stock &&
      html`<strong data-testid="line-warning">Only ${stock} in stock</strong>`}
    `;
  }
}
BasketLine.define("basket-line");

class OrderForm extends JodsElement {
  render() {
    return html`
      <h2>Order</h2>
      <form @submit=${sendOrder}>
        <ul>
          ${order.lines.map(
            (line) => html`<li key=${line.id} data-testid="line">
              <basket-line .line=${line}></basket-line>
            </li>`
          )}
        </ul>
        <input
          aria-label="Discount code"
          data-testid="code"
          .value=${discount.text}
          @input=${(event: Event) => (discount.text = value(event))}
        />
        <button type="button" data-testid="apply-code" @click=${applyCode}>Apply</button>
        ${discount.error && html`<p data-testid="code-error">${discount.error}</p>`}
        ${discount.code && html`<p>${discount.percent}% off with ${discount.code}</p>`}
        <p>Total: <span data-testid="total">${money(total())}</span></p>
        <input
          type="email"
          aria-label="Email"
          data-testid="email"
          .value=${order.email}
          @input=${(event: Event) => (order.email = value(event))}
        />
        <textarea
          aria-label="Note"
          data-testid="note"
          .value=${order.note}
          @input=${(event: Event) => (order.note = value(event))}
        ></textarea>
        <button data-testid="send" ?disabled=${!canSend()}>Send order</button>
        ${sending.error && html`<p data-testid="order-error">${sending.error}</p>`}
        ${sending.number &&
        html`<p>Order <b data-testid="order-number">${sending.number}</b> is sent</p>`}
      </form>
    `;
  }
}
OrderForm.define("order-form");

document.querySelector("#app")!.innerHTML =
  "<h1>Tea shop</h1><product-search></product-search><order-form></order-form>";
