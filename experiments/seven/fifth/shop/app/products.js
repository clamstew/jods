import { computed, json } from "jods";
import { define, JodsElement } from "jods/element";
import { html } from "jods/html";
import { uid } from "./calc.js";
import { t } from "./i18n.js";
import { nav } from "./router.js";
import { moveBy, removeMany, setMany, settings, shop, view } from "./stores.js";
import { focusIn, pickBox, rowsOf, searchField } from "./ui.js";

// A row is a component here: it follows only its own product
class ProductRow extends JodsElement {
  static props = { product: null };
  render({ product: p }) {
    return html`
      <td>${pickBox("products", p.id)}</td>
      <td><input class="name" .value=${p.name} @input=${e => p.name = e.target.value} /></td>
      <td><input class="price" type="number" step="0.01" .value=${p.price} @change=${e => p.price = e.target.valueAsNumber || 0} /></td>
      <td><select class="tax" .value=${String(p.tax)} @change=${e => p.tax = Number(e.target.value)}>${[0, 7, 19].map(r => html`<option value=${r}>${r}%</option>`)}</select></td>
      <td><select class="group" @change=${e => p.group = e.target.value}>${["goods", "service"].map(g => html`<option value=${g} ?selected=${p.group === g}>${g}</option>`)}</select></td>
      <td><input class="active" type="checkbox" .checked=${p.active} @change=${e => p.active = e.target.checked} /></td>
      <td><button class="less" ?disabled=${p.stock <= 0} @click=${() => p.stock--}>-</button><b class="stock">${p.stock}</b><button class="more" @click=${() => p.stock++}>+</button></td>
      <td><money-tag value=${p.price}></money-tag></td>
      <td><button class="up" @click=${() => moveBy(shop.products, p, -1)}>${t("act.up")}</button><button class="down" @click=${() => moveBy(shop.products, p, 1)}>${t("act.down")}</button>
        <button class="x" @click=${() => shop.products.splice(shop.products.findIndex(o => o.id === p.id), 1)}>×</button></td>`;
  }
}
ProductRow.define("product-row");

const listed = computed(() => {
  const { rows, page } = rowsOf(shop.products, "products", p => p.name);
  const all = nav.query.all === "1";
  const size = all ? Infinity : settings.perPage;
  const pages = all ? 1 : Math.max(1, Math.ceil(rows.length / size));
  const at = Math.min(page, pages - 1);
  return { count: rows.length, pages, page: at, rows: all ? rows : rows.slice(at * size, (at + 1) * size) };
});

define("stock-sum", () => html`<p class="stock-sum">${json(shop).products.reduce((sum, p) => sum + p.stock, 0)}</p>`);

class ProductTable extends JodsElement {
  add() {
    shop.products.unshift({ id: uid(), name: "", price: 0, tax: settings.defaultTax, active: true, group: "goods", stock: 0 });
    view.products.q = "";
    focusIn(this, "product-row .name");
  }
  render() {
    const { rows, pages, page, count } = listed();
    const picked = view.products.selected;
    return html`<h1>${t("nav.products")}</h1>${searchField("products")}
      <button class="add" @click=${() => this.add()}>${t("act.add")}</button>
      <button class="sort-now" @click=${() => shop.products.sort((a, b) => a.name.localeCompare(b.name))}>A-Z</button>
      <button class="reverse" @click=${() => shop.products.reverse()}>Z-A</button>
      <p class="count">${t("rows", { count })}</p>
      <table><thead><tr><th></th>${["name", "price", "tax", "group"].map(f => html`<th><sort-head field=${f} label=${t(`field.${f}`)}></sort-head></th>`)}<th>✓</th><th>${t("field.stock")}</th></tr></thead>
        <tbody>${rows.map(p => html`<product-row key=${p.id} data-id=${p.id} .product=${p}></product-row>`)}</tbody></table>
      <page-bar .pages=${pages} .page=${page}></page-bar><stock-sum></stock-sum>
      ${picked.length ? html`<p class="bulk">${t("picked", { count: picked.length })}
        <button class="off" @click=${() => setMany("products", picked, "active", false)}>off</button>
        <button class="dearer" @click=${() => { for (const p of shop.products) if (picked.includes(p.id)) p.price = Math.round(p.price * 110) / 100; }}>+10%</button>
        <button class="bulk-remove" @click=${() => removeMany("products", picked)}>${t("act.remove")}</button></p>` : null}`;
  }
}
ProductTable.define("product-table");
export const productsPage = () => html`<main><product-table></product-table></main>`;
