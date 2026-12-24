import { computed, effect, signal } from "@preact/signals";

export type Product = { id: string; name: string; price: number; stock: number };
export type Line = { id: string; name: string; price: number; quantity: number };

export async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, options);
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.error ?? "The server has a problem. Please try again.");
  }
  return response.json();
}

// Search
export const query = signal("");
export const attempt = signal(0);
export const results = signal<Product[] | null>(null);
export const searching = signal(false);
export const searchFailed = signal(false);

effect(() => {
  attempt.value; // a retry searches again
  const q = query.value.trim();
  searchFailed.value = false;
  searching.value = q !== "";
  if (!q) {
    results.value = null;
    return;
  }
  const controller = new AbortController();
  const { signal } = controller;
  const timer = setTimeout(async () => {
    try {
      const found = await request<Product[]>(`/api/products?q=${encodeURIComponent(q)}`, { signal });
      if (signal.aborted) return;
      results.value = found;
      stock.value = {
        ...stock.peek(),
        ...Object.fromEntries(found.map((product) => [product.id, product.stock])),
      };
    } catch {
      if (signal.aborted) return;
      results.value = null;
      searchFailed.value = true;
    }
    searching.value = false;
  }, 200);
  return () => {
    clearTimeout(timer);
    controller.abort();
  };
});

// Stock
export const stock = signal<Record<string, number>>({});

setInterval(async () => {
  try {
    stock.value = { ...stock.value, ...(await request<Record<string, number>>("/api/stock")) };
  } catch {
    // Keep the last numbers and ask again next time.
  }
}, 5000);

// Basket
export const basket = signal<Line[]>([]);
export const total = computed(() =>
  basket.value.reduce((sum, line) => sum + line.price * line.quantity, 0)
);

export function setQuantity(id: string, quantity: number) {
  basket.value = basket.value.map((line) => (line.id === id ? { ...line, quantity } : line));
}

export function addToBasket({ id, name, price }: Product) {
  const line = basket.value.find((line) => line.id === id);
  if (line) setQuantity(id, line.quantity + 1);
  else basket.value = [...basket.value, { id, name, price, quantity: 1 }];
}

export function removeLine(id: string) {
  basket.value = basket.value.filter((line) => line.id !== id);
}

// Order
export const email = signal("");
export const note = signal("");
export const sending = signal(false);
export const orderError = signal("");
export const orderNumber = signal("");
export const canSend = computed(
  () =>
    !sending.value &&
    email.value.trim() !== "" &&
    basket.value.length > 0 &&
    basket.value.every((line) => line.quantity > 0)
);

export async function sendOrder() {
  if (!canSend.value) return;
  sending.value = true;
  orderError.value = "";
  orderNumber.value = "";
  try {
    const { number } = await request<{ number: string }>("/api/orders", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: email.value.trim(),
        note: note.value,
        lines: basket.value.map(({ id, quantity }) => ({ id, quantity })),
      }),
    });
    orderNumber.value = number;
    basket.value = [];
    email.value = "";
    note.value = "";
  } catch (error) {
    orderError.value = (error as Error).message;
  }
  sending.value = false;
}
