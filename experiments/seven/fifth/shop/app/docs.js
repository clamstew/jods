import { computed } from "jods";
import { define, JodsElement } from "jods/element";
import { html } from "jods/html";
import { lineNet } from "./calc.js";
import { t } from "./i18n.js";
import { go, link, nav } from "./router.js";
import { addDoc, addLine, copyDoc, findBy, moveBy, pickProduct, settings, shop, view } from "./stores.js";
import { ask, pickBox, searchField } from "./ui.js";

const shownDocs = computed(() => {
  const { kind = "", status = "" } = nav.query;
  const q = view.docs.q.toLowerCase();
  return shop.docs.filter(d => (!kind || d.kind === kind) && (!status || d.status === status) && (!q || `${d.number} ${shop.customerById[d.customerId] ?? ""} ${d.note}`.toLowerCase().includes(q)));
});

define("doc-list", () => html`
  <h1>${t("nav.docs")}</h1>
  <x-tabs active=${nav.query.kind || "all"}>
    <x-tab name="all" href=${link("docs")}>*</x-tab>
    ${["quote", "invoice"].map(k => html`<x-tab name=${k} href=${link("docs", { kind: k })}>${t(`kind.${k}`)}</x-tab>`)}
  </x-tabs>
  ${searchField("docs")}
  ${["quote", "invoice"].map(k => html`<button class="add-${k}" @click=${() => go(`docs/${addDoc(k)}`)}>${t("act.add")}: ${t(`kind.${k}`)}</button>`)}
  <ul class="docs">${shownDocs().map(d => html`<li key=${d.id} data-id=${d.id}>
    ${pickBox("docs", d.id)} <a href=${link(`docs/${d.id}`)}>${t(`kind.${d.kind}`)} ${d.number}</a>
    <span class="who">${shop.customerById[d.customerId] ?? "-"}</span>
    <status-tag value=${d.status}></status-tag> <money-tag strong .value=${shop.totals[d.id].gross}></money-tag>
    ${d.rush ? html`<em>!</em>` : ""}</li>`)}</ul>
  ${shownDocs().length === 0 ? html`<p class="empty">${t("empty")}</p>` : ""}`);

class LineRow extends JodsElement {
  static props = { line: null, doc: null, index: 0 };
  render({ line, doc, index }) {
    const active = shop.products.filter(p => p.active || p.id === line.productId);
    return html`<span class="nr">${index + 1}</span>
      <select class="product" .value=${line.productId} @change=${e => pickProduct(line, e.target.value)}>
        <option value="">-</option>${active.map(p => html`<option key=${p.id} value=${p.id}>${p.name}</option>`)}</select>
      <input class="text" .value=${line.text} @input=${e => line.text = e.target.value} />
      <input class="qty" type="number" .value=${line.qty} @input=${e => line.qty = e.target.value === "" ? "" : e.target.valueAsNumber} />
      <input class="price" type="number" step="0.01" .value=${line.price} @input=${e => line.price = e.target.value === "" ? "" : e.target.valueAsNumber} />
      <select class="tax" .value=${line.tax} @change=${e => line.tax = +e.target.value}><option value="0">0</option><option value="7">7</option><option value="19">19</option></select>
      <input class="discount" type="range" min="0" max="50" step="5" .value=${line.discount} @input=${e => line.discount = +e.target.value} />
      <money-tag class="net" value=${lineNet(line) / 100}></money-tag>
      <button class="up" ?disabled=${index === 0} @click=${() => moveBy(doc.lines, line, -1)}>${t("act.up")}</button>
      <button class="down" ?disabled=${index === doc.lines.length - 1} @click=${() => moveBy(doc.lines, line, 1)}>${t("act.down")}</button>
      <button class="x" @click=${() => doc.lines.splice(index, 1)}>×</button>`;
  }
}
LineRow.define("line-row");

define("doc-sums", { doc: null }, ({ doc }) => {
  const sums = shop.totals[doc.id];
  return sums && html`<dl class="sums"><dt>netto</dt><dd><money-tag .value=${sums.net}></money-tag></dd>
    ${sums.taxes.map(tax => html`<dt key=${`t${tax.rate}`}>${tax.rate}%</dt><dd><money-tag .value=${tax.amount}></money-tag></dd>`)}
    <dt>${t("field.gross")}</dt><dd class="gross"><money-tag strong .value=${sums.gross}></money-tag></dd></dl>`;
});

class DocEditor extends JodsElement {
  static props = { docId: "" };
  render({ docId }) {
    const doc = findBy(shop.docs, docId);
    if (!doc) return html`<p class="empty">${t("missing")}</p>`;
    return html`<x-card foldable tone=${doc.status}><h1 slot="title">${t(`kind.${doc.kind}`)} ${doc.number}</h1>
      <label>${t("field.customer")} <select class="customer" .value=${doc.customerId} @change=${e => doc.customerId = e.target.value}>
        <option value="">-</option>${shop.customers.map(c => html`<option value=${c.id}>${c.name}</option>`)}</select></label>
      <label>${t("field.date")} <input class="date" type="date" .value=${doc.date} @change=${e => doc.date = e.target.value} /></label>
      <fieldset class="status">${["draft", "sent", "paid"].map(s => html`<label><input type="radio" name="status" value=${s} .checked=${doc.status === s} @change=${() => doc.status = s} />${t(`status.${s}`)}</label>`)}</fieldset>
      <select class="tags" multiple @change=${e => doc.tags = [...e.target.selectedOptions].map(o => o.value)}>${settings.tags.map(tag => html`<option .selected=${doc.tags.includes(tag)}>${tag}</option>`)}</select>
      <label><input class="rush" type="checkbox" .checked=${doc.rush} @change=${() => doc.rush = !doc.rush} /> !</label>
      <label>${t("field.note")} <textarea class="note" .value=${doc.note} @input=${e => doc.note = e.target.value}></textarea></label></x-card>
      <div class="lines">${doc.lines.map((line, i) => html`<line-row key=${line.id} data-id=${line.id} .line=${line} .doc=${doc} index=${i}></line-row>`)}</div>
      <button class="add-line" @click=${() => addLine(doc)}>${t("act.add")}</button>
      <doc-sums .doc=${doc}></doc-sums>
      <button class="copy" @click=${() => go(`docs/${copyDoc(doc)}`)}>${t("act.copy")}</button>
      ${doc.kind === "quote" && html`<button class="to-invoice" @click=${() => go(`docs/${copyDoc(doc, { kind: "invoice", status: "draft" })}`)}>${t("act.invoice")}</button>`}
      <button class="remove" @click=${async () => {
        if (!(await ask(t("sure", { what: doc.number })))) return;
        shop.docs.splice(shop.docs.findIndex(d => d.id === docId), 1);
        go("docs");
      }}>${t("act.remove")}</button>`;
  }
}
DocEditor.define("doc-editor");
export const docsPage = () => html`<main>${nav.id ? html`<doc-editor key=${nav.id} doc-id=${nav.id}></doc-editor>` : html`<doc-list></doc-list>`}</main>`;
