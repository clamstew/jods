// The servers of three of the apps, as their API.md says.
const tea = (id, name, price, stock) => ({ id, name, price, stock });
const more = Array.from({ length: 23 }, (_, i) => tea("m" + i, `Herbal tea ${i + 1}`, 400 + i * 10, 5 + (i % 4)));
export const orders = (method, url, body, w) => {
  const all = (w.data.shop ||= { products: [tea("p1", "Green tea", 350, 12), tea("p2", "Black tea", 1000, 3), tea("p3", "Mint <b>fresh</b> & co", 275, 8), tea("p4", "Teapot", 2499, 1), ...more], asked: 0, orders: 0 });
  if (url.pathname === "/api/products") { const q = (url.searchParams.get("q") ?? "").trim().toLowerCase(), p = +(url.searchParams.get("page") ?? 1); return [200, all.products.filter((x) => x.name.toLowerCase().includes(q)).slice((p - 1) * 20, p * 20)]; }
  if (url.pathname === "/api/stock") { all.asked++; return [200, Object.fromEntries(all.products.map((p, i) => [p.id, Math.max(0, p.stock - Math.floor(all.asked / (i + 2)))]))]; }
  if (url.pathname === "/api/orders") return body.email?.startsWith("a@") ? [400, { error: "This address is closed" }] : [201, { number: "A-" + ++all.orders }];
  if (url.pathname.startsWith("/api/discounts/")) return decodeURIComponent(url.pathname.split("/").pop()) === "TEA10" ? [200, { percent: 10 }] : [404, { error: "No such code" }];
};
// The first answer is yes, then no because of one field, then no for all
export const expenses = (method, url, body, w) => {
  if (url.pathname !== "/api/claims") return;
  const n = (w.data.n = (w.data.n ?? 0) + 1);
  if (n % 3 === 2) return [400, { errors: [{ field: "account", text: "This account is closed" }, { field: "amount", expense: body.expenses.length - 1, text: "There is no receipt for this" }] }];
  if (n % 3 === 0) return [400, { error: "Try it in an hour" }];
  return [201, { number: "E-" + n }];
};
export const camp = (method, url, body, w) => {
  if (url.pathname !== "/api/signups") return;
  const n = (w.data.n = (w.data.n ?? 0) + 1), field = ["week", "email", "phone", "name", "age", "activity"][(n >> 2) % 6];
  return n % 4 === 1 ? [201, { number: "C-" + n }] : n % 4 === 2 ? [400, { error: `The office says no to the ${field}`, field }] : n % 4 === 3 ? [400, { error: "Try it in an hour" }] : [500, null];
};
export const apis = { camp, orders, "orders-followup": orders, expenses };
