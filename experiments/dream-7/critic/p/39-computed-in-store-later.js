// faq.md#derived: cart.total = computed(...)
import { computed, json, store } from "jods";
const cart = store({ items: [{ price: 2, quantity: 3 }] });
cart.total = computed(() => cart.items.reduce((sum, item) => sum + item.price * item.quantity, 0));
console.log("total + 1 =", String(cart.total + 1).slice(0, 40), "| json:", JSON.stringify(json(cart)));
try { cart.total = 1; console.log("no error for cart.total = 1"); } catch (e) { console.log(e.name); }
