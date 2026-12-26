import { draw } from "jods";

type Product = { id: string; name: string; price: number; stock: number };
type Line = { id: string; name: string; price: number; quantity: number | null };

export const search = {
  text: "",
  results: [] as Product[],
  done: false,
  running: false,
  failed: false,
};
const stock: Record<string, number> = {};
export const order = { lines: [] as Line[], email: "", note: "" };
export const sending = { busy: false, error: "", number: "" };

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, options);
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.error ?? "The server has a problem. Please try again.");
  }
  return response.json();
}

let controller = new AbortController();

export async function find() {
  controller.abort();
  controller = new AbortController();
  const { signal } = controller;
  const q = search.text.trim();
  Object.assign(search, { running: q !== "", done: false, failed: false });
  if (!q) search.results = [];
  await new Promise((resolve) => setTimeout(resolve, 200));
  if (!q || signal.aborted) return;
  const found = await request<Product[]>(`/api/products?q=${encodeURIComponent(q)}`, {
    signal,
  }).catch(() => null);
  if (signal.aborted) return;
  for (const product of found ?? []) stock[product.id] = product.stock;
  Object.assign(search, { results: found ?? [], running: false, done: true, failed: !found });
}

setInterval(async () => {
  try {
    Object.assign(stock, await request("/api/stock"));
    draw();
  } catch {
    // Keep the last numbers and ask again next time.
  }
}, 5000);

export const nothingFound = () => search.done && !search.failed && search.results.length === 0;
export const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;
export const inStock = ({ id }: Product | Line) => stock[id] ?? 0;
export const tooMany = (line: Line) => (line.quantity ?? 0) > (stock[line.id] ?? Infinity);
export const total = () =>
  order.lines.reduce((sum, line) => sum + line.price * (line.quantity ?? 0), 0);
export const canSend = () =>
  !sending.busy &&
  order.email.trim() !== "" &&
  order.lines.length > 0 &&
  order.lines.every((line) => Number.isInteger(line.quantity) && line.quantity! > 0);

export function addToBasket({ id, name, price }: Product) {
  const line = order.lines.find((line) => line.id === id);
  if (line) line.quantity = (line.quantity ?? 0) + 1;
  else order.lines.push({ id, name, price, quantity: 1 });
}

export function removeLine(line: Line) {
  order.lines.splice(order.lines.indexOf(line), 1);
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
