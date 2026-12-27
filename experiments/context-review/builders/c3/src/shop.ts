import { computed, store } from "jods";
import { persist } from "jods/persist/local";
import { products } from "./products";

export const cart = store({
  quantities: {} as Record<string, number>, // by product id; 0 or missing: not in the cart
  count: computed((): number => products.reduce((sum, p) => sum + quantity(p.id), 0)),
  total: computed((): number => products.reduce((sum, p) => sum + quantity(p.id) * p.price, 0)), // in EUR
});
persist(cart, "cart", { validate: data => data.quantities instanceof Object });

export function quantity(id: string) {
  return cart.quantities[id] ?? 0;
}

export function setQuantity(id: string, value: number) {
  cart.quantities[id] = value;
}

// Its own store, so only the cart is saved.
export const settings = store({ currency: "EUR" as "EUR" | "USD", dark: false });

export function formatPrice(eur: number) {
  return settings.currency === "USD" ? `$${(eur * 1.1).toFixed(2)}` : `€${eur.toFixed(2)}`;
}

export function themed(name: string) {
  return settings.dark ? `${name} dark` : name;
}
