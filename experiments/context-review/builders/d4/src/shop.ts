import { computed, store } from "jods";
import { persist } from "jods/persist/local";
import { products, type Product } from "./products";

export type CartLine = { id: string; quantity: number };

export const shop = store({
  cart: [] as CartLine[],
  currency: "EUR",
  dark: false,
  count: computed((): number => shop.cart.reduce((sum, line) => sum + line.quantity, 0)),
  totalEur: computed((): number =>
    shop.cart.reduce((sum, line) => sum + productOf(line).eur * line.quantity, 0)),
});
// A saved cart with a product we no longer sell is not loaded.
persist(shop, "shop", { validate: data => data.cart.every(productOf) });

export function productOf(line: CartLine) {
  return products.find(p => p.id === line.id)!;
}

export function addToCart(product: Product) {
  const line = shop.cart.find(l => l.id === product.id);
  if (line) line.quantity++;
  else shop.cart.push({ id: product.id, quantity: 1 });
}

export function removeLine(line: CartLine) {
  shop.cart = shop.cart.filter(l => l.id !== line.id);
}

export function takeOne(line: CartLine) {
  if (line.quantity > 1) line.quantity--;
  else removeLine(line);
}

const usdPerEur = 1.1;

/** The amount in the chosen currency: "€12.00" or "$13.20". */
export function formatPrice(eur: number) {
  const { currency } = shop;
  return new Intl.NumberFormat("en-US", { style: "currency", currency })
    .format(currency === "USD" ? eur * usdPerEur : eur);
}
