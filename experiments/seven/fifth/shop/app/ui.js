import { flush, store } from "jods";
import { ancestor, define, JodsElement } from "jods/element";
import { html } from "jods/html";
import { money, t } from "./i18n.js";
import { link, nav } from "./router.js";
import { view } from "./stores.js";

// A box with a title: shadow root and slots
class XCard extends JodsElement {
  static shadow = true;
  static styles = ":host { display: block; border: 1px solid #ccc; padding: 8px; margin: 8px 0 } header { font-weight: bold }";
  static props = { tone: "", foldable: false };
  state = store({ folded: false });
  render({ tone, foldable, state }) {
    return html`<header class="head ${tone}"><slot name="title"></slot>
        ${foldable && html`<button type="button" class="fold" aria-expanded=${!state.folded} @click=${() => state.folded = !state.folded}>${state.folded ? "+" : "-"}</button>`}</header>
      <div ?hidden=${state.folded}><slot></slot></div>`;
  }
}
XCard.define("x-card");

// Tabs, written as elements
export class XTabs extends JodsElement {
  static shadow = true;
  static props = { active: "" };
  now = store({ active: "" }); // the tabs inside follow this
  render({ active, now }) {
    if (now.active !== active) now.active = active;
    return html`<slot></slot>`;
  }
}
XTabs.define("x-tabs");
class XTab extends JodsElement {
  static shadow = true;
  static props = { name: "", href: "" };
  render({ name, href }) {
    const tabs = ancestor(this, XTabs);
    return html`<a href=${href} ?data-active=${tabs.now.active === name}><slot></slot></a>`;
  }
}
XTab.define("x-tab");

define("money-tag", { value: 0, strong: false }, ({ value, strong }) => strong ? html`<b>${money(value)}</b>` : html`<span>${money(value)}</span>`);
define("status-tag", { value: "draft" }, ({ value }) => html`<i class="status ${value}">${t(`status.${value}`)}</i>`);
define("notice-list", () => html`${view.notices.map(n => html`<p key=${n.id} role="status">${n.text}</p>`)}`);

// A column title that sorts
define("sort-head", { field: "", label: "" }, ({ field, label }) => {
  const { sort = "", dir = "1", ...rest } = nav.query;
  const mine = sort === field;
  return html`<a href=${link(nav.page, { ...rest, sort: field, dir: mine && dir === "1" ? "-1" : "1", page: "" })}
    aria-sort=${mine ? (dir === "1" ? "ascending" : "descending") : null}>${label}${mine ? (dir === "1" ? " ▲" : " ▼") : ""}</a>`;
});
define("page-bar", { pages: 1, page: 0 }, ({ pages, page }) => html`<nav class="pages">
  ${Array.from({ length: Math.min(pages, 12) }, (_, i) => html`<a key=${i} href=${link(nav.page, { ...nav.query, page: i || "" })} aria-current=${i === page ? "page" : null}>${i + 1}</a>`)}
</nav>`);

// One dialog for all questions: const yes = await ask("Delete?")
const dialog = store({ open: false, text: "" });
let answer = () => {};
export function ask(text) {
  Object.assign(dialog, { open: true, text });
  return new Promise(resolve => (answer = resolve));
}
function close(yes) {
  dialog.open = false;
  answer(yes);
}
class AskDialog extends JodsElement {
  render() {
    return html`<dialog @close=${() => dialog.open && close(false)}>
      <p>${dialog.text}</p>
      <button id="ask-yes" @click=${() => close(true)}>OK</button>
      <button id="ask-no" @click=${() => close(false)}>${t("act.cancel")}</button>
    </dialog>`;
  }
  onrender() {
    const box = this.querySelector("dialog");
    if (dialog.open && !box.open) box.showModal();
    if (!dialog.open && box.open) box.close();
  }
}
AskDialog.define("ask-dialog");

// Filter, sort and cut a list the way the address says
export function rowsOf(list, part, text) {
  const { sort, dir = "1", page = "0" } = nav.query;
  const q = view[part].q.trim().toLowerCase();
  let rows = q ? list.filter(row => text(row).toLowerCase().includes(q)) : [...list];
  if (sort) rows.sort((a, b) => (a[sort] > b[sort] ? 1 : a[sort] < b[sort] ? -1 : 0) * dir);
  return { rows, page: Number(page) || 0 };
}
export const searchField = part => html`<input type="search" class="q" aria-label="search" .value=${view[part].q} @input=${e => view[part].q = e.target.value} />`;
export const pickBox = (part, id) => html`<input type="checkbox" class="pick" .checked=${view[part].selected.includes(id)}
  @change=${e => e.target.checked ? view[part].selected.push(id) : view[part].selected = view[part].selected.filter(x => x !== id)} />`;
export const error = key => key && html`<small class="error">${t(key)}</small>`;
export function focusIn(element, selector) { flush(); element.querySelector(selector)?.focus(); }
