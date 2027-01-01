import { computed, json, store } from "jods";
import { history } from "jods/history";
import { totalsOf, uid, today } from "./calc.js";
import { freshDesk, seed } from "./seed.js";

const params = new URLSearchParams(location.search);
export const live = params.has("live"), nested = params.has("nested"); // nested: one store that holds both, with one undo and one place on the device
const { persist, sync } = await import(live ? "jods/live" : "jods/persist");

const start = () => (live ? { customers: [], products: [], docs: [], board: [], desk: { ...freshDesk(), budget: {} } } : seed(+params.get("n") || 0));
export const PARTS = ["customers", "products", "docs", "board"];

// What people can undo, and what is shared.
export const shop = store({
  ...start(),
  totals: computed(() => Object.fromEntries(shop.docs.map(d => [d.id, totalsOf(d)]))),
  owed: computed(() => shop.docs.reduce((sum, d) => sum + (d.kind === "invoice" && d.status === "sent" ? shop.totals[d.id].gross : 0), 0)),
  nextNumber: computed(() => 1 + Math.max(0, ...shop.docs.map(d => d.number))),
  customerById: computed(() => Object.fromEntries(shop.customers.map(c => [c.id, c.name]))),
});


// Only this device, no undo.
export const settings = store({
  locale: "en", currency: "EUR", perPage: 5, theme: "light", showNet: true, defaultTax: 19,
  company: { name: "Squirrel & Duck", vat: "" },
  tags: ["vip", "rush", "export"],
});
const all = nested ? store({ shop, settings }) : null;
export const shopHistory = history(all ?? shop);
export const shopDevice = persist(all ?? shop, live ? "shop-live" : all ? "app" : "shop");
if (!all) persist(settings, live ? "settings-live" : "settings");
export const server = live ? sync(shop, `ws://${location.host}/live`) : null;

// What somebody is typing: only this tab, also after a reload.
export const drafts = store({ customers: {}, comment: "" });
if (!live) persist(drafts, "drafts", sessionStorage);

// What is open or selected: only here, only now.
export const view = store({
  customers: { q: "", selected: [] },
  products: { q: "", selected: [] },
  docs: { q: "", selected: [] },
  ticks: 0,
  notices: [],
});

export { freshDesk };

// ---- changes, each with a name
export const findBy = (list, id) => list.find(item => item.id === id);

export function saveCustomer(id) {
  const draft = json(drafts).customers[id];
  if (!draft) return id;
  if (id === "new") {
    id = uid();
    shop.customers.push({ ...draft, id });
    delete drafts.customers.new;
  } else {
    Object.assign(findBy(shop.customers, id) ?? {}, draft); // somebody may have deleted it
    delete drafts.customers[id];
  }
  return id;
}
export function removeMany(part, ids) {
  shop[part] = shop[part].filter(row => !ids.includes(row.id));
  if (part === "customers") for (const doc of shop.docs) if (ids.includes(doc.customerId)) doc.customerId = "";
  view[part].selected = [];
}
export function setMany(part, ids, field, value) {
  for (const row of shop[part]) if (ids.includes(row.id)) row[field] = value;
}
export function addDoc(kind) {
  const doc = { id: uid(), kind, number: shop.nextNumber, customerId: "", date: today(), due: "", status: "draft", tags: [], note: "", file: "", rush: false, lines: [] };
  shop.docs.unshift(doc);
  return doc.id;
}
export function copyDoc(doc, change = {}) {
  const copy = { ...json(doc), id: uid(), number: shop.nextNumber, ...change };
  copy.lines = copy.lines.map(line => ({ ...line, id: uid() }));
  shop.docs.push(copy);
  return copy.id;
}
export function addLine(doc) {
  doc.lines.push({ id: uid(), productId: "", text: "", qty: 1, price: 0, tax: settings.defaultTax, discount: 0 });
}
export function pickProduct(line, productId) {
  const product = findBy(shop.products, productId);
  line.productId = productId;
  if (product) Object.assign(line, { text: product.name, price: product.price, tax: product.tax });
}
export function moveBy(list, item, by) {
  const from = list.findIndex(other => other.id === item.id);
  const to = from + by;
  if (to < 0 || to >= list.length) return;
  const [moved] = list.splice(from, 1);
  list.splice(to, 0, moved);
}
export function moveTo(fromList, id, toList, beforeId) {
  const from = fromList.findIndex(item => item.id === id);
  if (from < 0 || id === beforeId) return;
  const [moved] = fromList.splice(from, 1);
  const to = beforeId ? toList.findIndex(item => item.id === beforeId) : toList.length;
  toList.splice(to < 0 ? toList.length : to, 0, moved);
}
export const exportText = () => JSON.stringify(Object.fromEntries(PARTS.map(part => [part, json(shop)[part]])));
export function importText(text) {
  const data = JSON.parse(text);
  for (const part of PARTS) if (!Array.isArray(data[part])) throw new Error(`No ${part}`);
  for (const part of PARTS) shop[part] = data[part];
}
export function notify(text) {
  const id = uid();
  view.notices.push({ id, text });
  setTimeout(() => { view.notices = view.notices.filter(n => n.id !== id); }, 400);
}
