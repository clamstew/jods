import { computed, json, store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { t } from "./i18n.js";
import { go, link, nav } from "./router.js";
import { drafts, findBy, notify, removeMany, saveCustomer, setMany, settings, shop, view } from "./stores.js";
import { ask, error, pickBox, rowsOf, searchField } from "./ui.js";

const listed = computed(() => {
  const { rows, page } = rowsOf(shop.customers, "customers", c => `${c.name} ${c.email} ${c.city}`);
  const pages = Math.max(1, Math.ceil(rows.length / settings.perPage));
  const at = Math.min(page, pages - 1);
  return { all: rows, count: rows.length, pages, page: at, rows: rows.slice(at * settings.perPage, (at + 1) * settings.perPage) };
});

class CustomerTable extends JodsElement {
  render() {
    const { all, rows, pages, page, count } = listed();
    const picked = view.customers.selected;
    return html`
      <h1>${t("nav.customers")}</h1>
      ${searchField("customers")} <a class="new" href=${link("customers/new")}>${t("act.add")}</a>
      <p class="count">${t("rows", { count })}</p>
      <table>
        <thead><tr>
          <th><input type="checkbox" class="all" .checked=${count > 0 && all.every(c => picked.includes(c.id))} .indeterminate=${picked.length > 0 && picked.length < count}
            @change=${e => view.customers.selected = e.target.checked ? all.map(c => c.id) : []} /></th>
          ${["name", "email", "city", "since", "status"].map(f => html`<th key=${f}><sort-head field=${f} label=${t(`field.${f}`)}></sort-head></th>`)}
        </tr></thead>
        <tbody>${rows.map(c => html`<tr key=${c.id} data-id=${c.id} class=${picked.includes(c.id) ? "picked" : ""}>
          <td>${pickBox("customers", c.id)}</td>
          <td><a href=${link(`customers/${c.id}`)}>${c.name}</a></td><td>${c.email}</td><td>${c.city}</td>
          <td>${c.since && t.date(new Date(c.since), { timeZone: "UTC" })}</td><td><status-tag value=${c.status}></status-tag></td>
        </tr>`)}</tbody>
      </table>
      ${!count && html`<p class="empty">${t("empty")}</p>`}
      <page-bar .pages=${pages} .page=${page}></page-bar>
      ${picked.length > 0 && html`<p class="bulk">${t("picked", { count: picked.length })}
        ${["lead", "active", "gone"].map(s => html`<button class="set-${s}" @click=${() => setMany("customers", picked, "status", s)}>${t(`status.${s}`)}</button>`)}
        <button class="bulk-remove" @click=${async () => { const ids = json(view).customers.selected; if (await ask(t("sure", { what: ids.length }))) removeMany("customers", ids); }}>${t("act.remove")}</button></p>`}
    `;
  }
}
CustomerTable.define("customer-table");

const fresh = () => ({ name: "", email: "", city: "", since: "", status: "lead", tags: [], news: false, limit: 0, contact: "email", note: "", file: "" });

class CustomerForm extends JodsElement {
  static props = { cid: "" };
  state = store({ tried: false });
  get customer() { return this.cid === "new" ? fresh() : findBy(shop.customers, this.cid); }
  get shown() { return drafts.customers[this.cid] ?? this.customer; }
  errors = computed(() => {
    const c = this.shown;
    return {
      name: c.name.trim() ? "" : "required",
      email: !c.email || /^\S+@\S+\.\S+$/.test(c.email) ? "" : "wrong",
      limit: c.limit >= 0 && c.limit !== "" ? "" : "wrong",
    };
  });
  // The first change makes the draft
  set(field, value) {
    drafts.customers[this.cid] ??= { ...json(shop).customers.find(c => c.id === this.cid) ?? fresh() };
    drafts.customers[this.cid][field] = value;
  }
  save() {
    this.state.tried = true;
    if (Object.values(this.errors()).some(Boolean)) return this.querySelector("[aria-invalid=true]")?.focus();
    saveCustomer(this.cid);
    notify(t("saved"));
    go("customers");
  }
  render({ cid, state }) {
    const c = this.shown;
    if (!c) return html`<p class="empty">${t("missing")}</p>`;
    const errors = this.errors();
    const field = (name, type) => html`<label key=${name}>${t(`field.${name}`)}
      <input name=${name} type=${type} .value=${c[name]} aria-invalid=${!!errors[name]} @input=${e => this.set(name, type === "number" ? (e.target.value === "" ? "" : e.target.valueAsNumber) : e.target.value)} />
      ${state.tried && error(errors[name])}</label>`;
    return html`<form class="customer" @submit=${() => this.save()}>
      <h1>${c.name || t("act.add")}</h1>
      ${[["name", "text"], ["email", "text"], ["city", "text"], ["since", "date"], ["limit", "number"]].map(([name, type]) => field(name, type))}
      <label>${t("field.status")} <select name="status" .value=${c.status} @change=${e => this.set("status", e.target.value)}>
        ${["lead", "active", "gone"].map(s => html`<option value=${s}>${t(`status.${s}`)}</option>`)}</select></label>
      <label>${t("field.tags")} <select name="tags" multiple @change=${e => this.set("tags", Array.from(e.target.selectedOptions, o => o.value))}>
        ${settings.tags.map(tag => html`<option key=${tag} value=${tag} .selected=${c.tags.includes(tag)}>${tag}</option>`)}</select></label>
      <label><input type="checkbox" name="news" .checked=${c.news} @change=${e => this.set("news", e.target.checked)} /> ${t("field.news")}</label>
      <fieldset>${["email", "phone", "post"].map(way => html`<label><input type="radio" name="contact" value=${way} .checked=${c.contact === way} @change=${() => this.set("contact", way)} /> ${way}</label>`)}</fieldset>
      <label>${t("field.note")} <textarea name="note" .value=${c.note} @input=${e => this.set("note", e.target.value)}></textarea></label>
      <label>${t("field.file")} <input type="file" name="file" @change=${e => this.set("file", e.target.files[0]?.name ?? "")} /> <span class="file">${c.file}</span></label>
      <button class="save">${t("act.save")}</button>
      <button type="button" class="cancel" ?disabled=${!drafts.customers[cid]} @click=${() => { delete drafts.customers[cid]; state.tried = false; }}>${t("act.cancel")}</button>
      ${cid !== "new" && html`<button type="button" class="remove" @click=${async () => { if (await ask(t("sure", { what: c.name }))) { removeMany("customers", [cid]); delete drafts.customers[cid]; go("customers"); } }}>${t("act.remove")}</button>`}
      ${cid !== "new" && html`<ul class="papers">${shop.docs.filter(d => d.customerId === cid).map(d => html`<li key=${d.id}><a href=${link(`docs/${d.id}`)}>${t(`kind.${d.kind}`)} ${d.number}</a> <money-tag value=${shop.totals[d.id].gross}></money-tag></li>`)}</ul>`}
    </form>`;
  }
}
CustomerForm.define("customer-form");
export const customersPage = () => html`<main>${nav.id ? html`<customer-form key=${nav.id} cid=${nav.id}></customer-form>` : html`<customer-table></customer-table>`}</main>`;
