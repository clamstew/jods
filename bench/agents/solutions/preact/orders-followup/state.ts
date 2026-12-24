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

const PAGE = 20;
export const canGetMore = signal(false);
export const loadingMore = signal(false);
let pages = 0;
let current: AbortSignal | undefined;

const getPage = (q: string, page: number, signal: AbortSignal) =>
  request<Product[]>(`/api/products?q=${encodeURIComponent(q)}&page=${page}`, { signal });

function show(products: Product[], found: Product[]) {
  results.value = products;
  canGetMore.value = found.length === PAGE;
  stock.value = {
    ...stock.peek(),
    ...Object.fromEntries(found.map((product) => [product.id, product.stock])),
  };
}

export async function getMore() {
  const signal = current;
  if (!signal || loadingMore.value) return;
  loadingMore.value = true;
  searchFailed.value = false;
  try {
    const found = await getPage(query.value.trim(), pages + 1, signal);
    if (signal.aborted) return;
    pages++;
    show([...(results.value ?? []), ...found], found);
  } catch {
    if (signal.aborted) return;
    moreFailed.value = true;
  }
  loadingMore.value = false;
}
export const moreFailed = signal(false);

effect(() => {
  attempt.value; // a retry searches again
  const q = query.value.trim();
  searchFailed.value = false;
  searching.value = q !== "";
  canGetMore.value = false;
  loadingMore.value = false;
  moreFailed.value = false;
  if (!q) {
    results.value = null;
    return;
  }
  const controller = new AbortController();
  const { signal } = controller;
  current = signal;
  const timer = setTimeout(async () => {
    try {
      const found = await getPage(q, 1, signal);
      if (signal.aborted) return;
      pages = 1;
      show(found, found);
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
const KEY = "tea-shop-order";

function load() {
  const empty = { lines: [] as Line[], email: "", note: "" };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return {
      lines: Array.isArray(saved?.lines) ? (saved.lines as Line[]) : empty.lines,
      email: String(saved?.email ?? ""),
      note: String(saved?.note ?? ""),
    };
  } catch {
    return empty;
  }
}
const saved = load();

export const basket = signal(saved.lines);
export const discount = signal<{ code: string; percent: number } | null>(null);
export const total = computed(() => {
  const sum = basket.value.reduce((sum, line) => sum + line.price * line.quantity, 0);
  return Math.round((sum * (100 - (discount.value?.percent ?? 0))) / 100);
});

export const code = signal("");
export const codeError = signal("");

export async function applyCode() {
  const text = code.value.trim();
  if (!text) return;
  codeError.value = "";
  try {
    const { percent } = await request<{ percent: number }>(`/api/discounts/${encodeURIComponent(text)}`);
    discount.value = { code: text, percent };
  } catch (error) {
    codeError.value = (error as Error).message;
  }
}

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
export const email = signal(saved.email);
export const note = signal(saved.note);

effect(() => {
  const text = JSON.stringify({ lines: basket.value, email: email.value, note: note.value });
  try {
    localStorage.setItem(KEY, text);
  } catch {
    // Storage is full or blocked: the page goes on without saving.
  }
});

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
        ...(discount.value && { code: discount.value.code }),
      }),
    });
    orderNumber.value = number;
    basket.value = [];
    email.value = "";
    note.value = "";
    discount.value = null;
    code.value = "";
  } catch (error) {
    orderError.value = (error as Error).message;
  }
  sending.value = false;
}
