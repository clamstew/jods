import { computed, store } from "jods";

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

export const shop = store({ stock: {} as Record<string, number> });
export const search = store({
  text: "",
  results: null as Product[] | null,
  running: false,
  failed: false,
});

let controller = new AbortController();

export function find(text = search.text) {
  controller.abort();
  controller = new AbortController();
  const { signal } = controller;
  const q = text.trim();
  Object.assign(search, { text, running: q !== "", failed: false });
  if (!q) search.results = null;
  else setTimeout(() => load(q, signal), 200);
}

async function load(q: string, signal: AbortSignal) {
  if (signal.aborted) return;
  try {
    const found = await request<Product[]>(`/api/products?q=${encodeURIComponent(q)}`, { signal });
    if (signal.aborted) return;
    search.results = found;
    for (const { id, stock } of found) shop.stock[id] = stock;
  } catch {
    if (signal.aborted) return;
    search.results = null;
    search.failed = true;
  }
  search.running = false;
}

setInterval(async () => {
  try {
    Object.assign(shop.stock, await request("/api/stock"));
  } catch {
    // Keep the last numbers and ask again next time.
  }
}, 5000);

export const order = store({ lines: [] as Line[], email: "", note: "" });
export const sending = store({ busy: false, error: "", number: "" });
export const total = computed(() =>
  order.lines.reduce((sum, line) => sum + line.price * line.quantity, 0)
);
export const canSend = computed(
  () =>
    !sending.busy &&
    order.email.trim() !== "" &&
    order.lines.length > 0 &&
    order.lines.every((line) => line.quantity > 0)
);

export function addToBasket({ id, name, price }: Product) {
  const line = order.lines.find((line) => line.id === id);
  if (line) line.quantity++;
  else order.lines.push({ id, name, price, quantity: 1 });
}

export async function sendOrder() {
  if (!canSend()) return;
  Object.assign(sending, { busy: true, error: "", number: "" });
  try {
    const { number } = await request<{ number: string }>("/api/orders", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: order.email.trim(),
        note: order.note,
        lines: order.lines.map(({ id, quantity }) => ({ id, quantity })),
      }),
    });
    sending.number = number;
    Object.assign(order, { lines: [], email: "", note: "" });
  } catch (error) {
    sending.error = (error as Error).message;
  }
  sending.busy = false;
}
