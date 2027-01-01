export const freshDesk = () => ({ order: ["chart", "budget", "grid", "flags", "notes"], budget: { M1: { plan: 20, real: 15 }, M2: { plan: 30, real: 35, hint: "hi" }, M3: { plan: 25, real: 5 } }, grid: [[1, 2, 3], [4, 5, 6]], flags: ["red"], notes: {}, plan: null });
const names = ["Ada Fern", "Bo Birch", "Cleo Ash", "Dan Moss", "Eve Reed", "Finn Oak", "Gia Pine", "Hal Elm", "Ida Yew", "Jon Ivy", "Kim Hazel", "Lou Maple"];
const goods = [["Acorn mug", 12.5, 19], ["Notebook", 7.9, 7], ["Consulting hour", 95, 19], ["Sticker set", 3.2, 7], ["Poster", 18, 19], ["Gift card", 25, 0], ["Workshop day", 840, 19], ["Pencil", 1.15, 7]];
export function seed(n = 0) {
  const customers = names.map((name, i) => ({ id: `c${i}`, name, email: `${name.split(" ")[0].toLowerCase()}@example.com`, city: ["Oslo", "Bonn", "Graz"][i % 3], since: `202${i % 6}-0${1 + (i % 9)}-1${i % 10}`, status: ["lead", "active", "gone"][i % 3], tags: i % 2 ? ["vip"] : [], news: i % 2 === 0, limit: 1000 * (i % 4), contact: "email", note: "", file: "" }));
  const products = goods.map(([name, price, tax], i) => ({ id: `p${i}`, name, price, tax, active: i !== 4, group: i % 3 === 2 ? "service" : "goods", stock: 10 * i }));
  for (let i = 0; i < n; i++) products.push({ id: `x${i}`, name: `Item ${i}`, price: (i * 7) % 90, tax: 19, active: true, group: "goods", stock: i % 50 });
  const docs = Array.from({ length: 9 }, (_, i) => ({
    id: `d${i}`, kind: i % 3 ? "invoice" : "quote", number: i + 1, customerId: `c${i}`, date: `2026-1${i % 3}-0${i + 1}`, due: "", status: ["draft", "sent", "paid"][i % 3], tags: [], note: "", file: "", rush: false,
    lines: Array.from({ length: 1 + (i % 4) }, (_, j) => { const p = products[(i + j) % 8]; return { id: `l${i}-${j}`, productId: p.id, text: p.name, qty: j + 1, price: p.price, tax: p.tax, discount: 0 }; }),
  }));
  const board = ["Ideas", "Doing", "Done"].map((name, i) => ({
    id: `s${i}`, name, open: true,
    cards: Array.from({ length: 3 - i }, (_, j) => ({ id: `k${i}-${j}`, text: `Card ${i}${j}`, done: i === 2, subs: Array.from({ length: j }, (_, k) => ({ id: `u${i}-${j}-${k}`, text: `Step ${k}`, done: false })) })),
  }));
  return { customers, products, docs, board, desk: { ...freshDesk(), budget: {} } };
}
