import { computed, store } from "jods";
import { persist } from "jods/persist/local";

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
  pages: 0,
  canGetMore: false,
  loadingMore: false,
  moreFailed: false,
});

const PAGE = 20;
const getPage = (q: string, page: number, signal: AbortSignal) =>
  request<Product[]>(`/api/products?q=${encodeURIComponent(q)}&page=${page}`, { signal });

function show(products: Product[], found: Product[]) {
  search.results = products;
  search.canGetMore = found.length === PAGE;
  for (const { id, stock } of found) shop.stock[id] = stock;
}

export async function getMore() {
  const { signal } = controller;
  if (search.loadingMore) return;
  Object.assign(search, { loadingMore: true, moreFailed: false });
  try {
    const found = await getPage(search.text.trim(), search.pages + 1, signal);
    if (signal.aborted) return;
    search.pages++;
    show([...(search.results ?? []), ...found], found);
  } catch {
    if (signal.aborted) return;
    search.moreFailed = true;
  }
  search.loadingMore = false;
}

let controller = new AbortController();

export function find(text = search.text) {
  controller.abort();
  controller = new AbortController();
  const { signal } = controller;
  const q = text.trim();
  Object.assign(search, {
    text,
    running: q !== "",
    failed: false,
    canGetMore: false,
    loadingMore: false,
    moreFailed: false,
  });
  if (!q) search.results = null;
  else setTimeout(() => load(q, signal), 200);
}

async function load(q: string, signal: AbortSignal) {
  if (signal.aborted) return;
  try {
    const found = await getPage(q, 1, signal);
    if (signal.aborted) return;
    search.pages = 1;
    show(found, found);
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
persist(order, "tea-shop-order", {
  validate: (data: any) =>
    Array.isArray(data.lines) && typeof data.email === "string" && typeof data.note === "string",
});

export const discount = store({ text: "", error: "", code: "", percent: 0 });

export async function applyCode() {
  const code = discount.text.trim();
  if (!code) return;
  discount.error = "";
  try {
    const { percent } = await request<{ percent: number }>(`/api/discounts/${encodeURIComponent(code)}`);
    Object.assign(discount, { code, percent });
  } catch (error) {
    discount.error = (error as Error).message;
  }
}

export const sending = store({ busy: false, error: "", number: "" });
export const total = computed(() => {
  const sum = order.lines.reduce((sum, line) => sum + line.price * line.quantity, 0);
  return Math.round((sum * (100 - discount.percent)) / 100);
});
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
        ...(discount.code && { code: discount.code }),
      }),
    });
    sending.number = number;
    Object.assign(order, { lines: [], email: "", note: "" });
    Object.assign(discount, { text: "", code: "", percent: 0 });
  } catch (error) {
    sending.error = (error as Error).message;
  }
  sending.busy = false;
}
