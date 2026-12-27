import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { products, type Product } from "./products";
import { addToCart, formatPrice, productOf, removeLine, shop, takeOne, type CartLine } from "./shop";

class ShopHeader extends JodsElement {
  render() {
    return html`
      <header class=${shop.dark && "dark"}>
        <h1>Shop</h1>
        <span>Cart: <span data-testid="count">${shop.count}</span></span>
        <select data-testid="currency" aria-label="Currency"
          .value=${shop.currency} @change=${e => shop.currency = e.target.value}>
          <option>EUR</option>
          <option>USD</option>
        </select>
        <button data-testid="theme" @click=${() => shop.dark = !shop.dark}>
          ${shop.dark ? "Light" : "Dark"} mode
        </button>
      </header>
    `;
  }
}
ShopHeader.define("shop-header");

class ProductCard extends JodsElement {
  static props = { product: null as Product | null };
  render({ product }: { product: Product }) {
    return html`
      <article class=${shop.dark && "dark"}>
        <h2>${product.name}</h2>
        <p data-testid="price">${formatPrice(product.eur)}</p>
        <button @click=${() => addToCart(product)}>Add</button>
      </article>
    `;
  }
}
ProductCard.define("product-card");

class ProductList extends JodsElement {
  render() {
    return html`<main>
      ${products.map(product => html`<product-card key=${product.id} .product=${product}></product-card>`)}
    </main>`;
  }
}
ProductList.define("product-list");

class CartLineRow extends JodsElement {
  static props = { line: null as CartLine | null };
  render({ line }: { line: CartLine }) {
    const { name, eur } = productOf(line);
    return html`
      <span>${name}</span>
      <button aria-label="One less ${name}" @click=${() => takeOne(line)}>-</button>
      <span>${line.quantity}</span>
      <button aria-label="One more ${name}" @click=${() => line.quantity++}>+</button>
      <span>${formatPrice(eur * line.quantity)}</span>
      <button @click=${() => removeLine(line)}>Remove</button>
    `;
  }
}
CartLineRow.define("cart-line");

class CartPanel extends JodsElement {
  render() {
    return html`
      <aside class=${shop.dark && "dark"}>
        <h2>Cart</h2>
        ${shop.cart.map(line => html`<cart-line key=${line.id} .line=${line}></cart-line>`)}
        <p>Total: <strong data-testid="total">${formatPrice(shop.totalEur)}</strong></p>
      </aside>
    `;
  }
}
CartPanel.define("cart-panel");

class ShopApp extends JodsElement {
  render() {
    return html`
      <shop-header></shop-header>
      <product-list></product-list>
      <cart-panel></cart-panel>
    `;
  }
}
ShopApp.define("shop-app");
