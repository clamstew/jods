import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { products, type Product } from "./products";
import { cart, formatPrice, quantity, setQuantity, settings, themed } from "./shop";

class ProductCard extends JodsElement {
  static props = { product: null as Product | null };
  render({ product }: typeof ProductCard.props) {
    const { id, name, price } = product!;
    return html`
      <article class=${themed("card")}>
        <h2>${name}</h2>
        <p data-testid="price">${formatPrice(price)}</p>
        <button @click=${() => setQuantity(id, quantity(id) + 1)}>Add</button>
      </article>
    `;
  }
}
ProductCard.define("product-card");

class ProductList extends JodsElement {
  render() {
    return html`
      <section class="products">
        ${products.map(p => html`<product-card key=${p.id} .product=${p}></product-card>`)}
      </section>
    `;
  }
}
ProductList.define("product-list");

class CartLine extends JodsElement {
  static props = { product: null as Product | null };
  render({ product }: typeof CartLine.props) {
    const { id, name, price } = product!;
    const count = quantity(id);
    return html`
      <div class="line">
        <span>${name}</span>
        <button @click=${() => setQuantity(id, count - 1)}>-</button>
        <span>${count}</span>
        <button @click=${() => setQuantity(id, count + 1)}>+</button>
        <span>${formatPrice(price * count)}</span>
        <button @click=${() => setQuantity(id, 0)}>Remove</button>
      </div>
    `;
  }
}
CartLine.define("cart-line");

class CartPanel extends JodsElement {
  render() {
    return html`
      <aside class=${themed("cart")}>
        <h2>Cart</h2>
        ${products
          .filter(p => quantity(p.id) > 0)
          .map(p => html`<cart-line key=${p.id} .product=${p}></cart-line>`)}
        <p>Total <strong data-testid="total">${formatPrice(cart.total)}</strong></p>
      </aside>
    `;
  }
}
CartPanel.define("cart-panel");

class ShopHeader extends JodsElement {
  render() {
    return html`
      <header class=${themed("header")}>
        <h1>Shop</h1>
        <span>Cart: <span data-testid="count">${cart.count}</span></span>
        <select
          data-testid="currency"
          aria-label="Currency"
          .value=${settings.currency}
          @change=${e => settings.currency = e.target.value}
        >
          <option>EUR</option>
          <option>USD</option>
        </select>
        <button data-testid="theme" @click=${() => settings.dark = !settings.dark}>
          ${settings.dark ? "Light" : "Dark"}
        </button>
      </header>
    `;
  }
}
ShopHeader.define("shop-header");

class ShopApp extends JodsElement {
  render() {
    return html`
      <shop-header></shop-header>
      <main>
        <product-list></product-list>
        <cart-panel></cart-panel>
      </main>
    `;
  }
}
ShopApp.define("shop-app");
