import { computed, json, onUpdate } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { boardPage } from "./board.js";
import { customersPage } from "./customers.js";
import { deskPage } from "./desk.js";
import { docsPage } from "./docs.js";
import { i18nStore, setLocale, t } from "./i18n.js";
import { productsPage } from "./products.js";
import { link, nav } from "./router.js";
import { pickLocale, settingsPage } from "./settings.js";
import { drafts, server, settings, shop, shopDevice, shopHistory, view } from "./stores.js";
import "./ui.js";

const latest = computed(() => [...shop.docs].sort((a, b) => b.number - a.number).slice(0, 4));
const homePage = () => html`<main><h1>${t("nav.home")}</h1><p class="hello">${t("hello", { name: settings.company.name })}</p>
  <p class="owed">${t("owed")}: <money-tag .value=${shop.owed}></money-tag></p>
  <ul class="counts">${["customers", "products", "docs"].map(p => html`<li key=${p}>${t(`nav.${p}`)}: ${shop[p].length}</li>`)}</ul>
  <ol class="latest">${latest().map(d => html`<li key=${d.id}><a href=${link(`docs/${d.id}`)}>${d.number}</a> ${shop.customerById[d.customerId]}</li>`)}</ol>
  <textarea class="comment" .value=${drafts.comment} @input=${e => drafts.comment = e.target.value}></textarea></main>`;

const pages = { customers: customersPage, products: productsPage, docs: docsPage, board: boardPage, desk: deskPage, settings: settingsPage };

class BackOffice extends JodsElement {
  onconnect() {
    addEventListener("keydown", e => {
      if (e.composedPath()[0].closest?.("input, textarea, select, [contenteditable]")) return;
      if (e.key === "z" && e.ctrlKey) shopHistory.undo();
    }, { signal: this.signal });
    const timer = setInterval(() => view.ticks++, 100);
    this.signal.addEventListener("abort", () => clearInterval(timer));
  }
  render() {
    return html`<header><nav class="top">${["", ...Object.keys(pages)].map(p => html`<a key=${p} href=${link(p)} aria-current=${nav.page === p ? "page" : null}>${t(`nav.${p || "home"}`)}</a>`)}</nav>
        <button id="undo" ?disabled=${!shopHistory.canUndo} @click=${shopHistory.undo}>${t("act.undo")}</button>
        <button id="redo" ?disabled=${!shopHistory.canRedo} @click=${shopHistory.redo}>${t("act.redo")}</button>
        <span id="steps">${shopHistory.currentIndex} / ${shopHistory.length}</span>
        <button id="lang" @click=${() => pickLocale(settings.locale === "en" ? "de" : "en")}>${settings.locale}</button>
        <span id="ticks">${view.ticks}</span>${!shopDevice.open && html`<b id="full">Not saved</b>`}
        ${server && html`<span id="online">${server.open ? "online" : "offline"} ${server.waiting}</span>`}</header>
      ${(pages[nav.page] ?? homePage)()}
      <ask-dialog></ask-dialog><notice-list></notice-list>`;
  }
}
BackOffice.define("back-office");
onUpdate(settings, () => { document.documentElement.dataset.theme = settings.theme; document.documentElement.lang = settings.locale; });
onUpdate(nav, () => { document.title = `${nav.page || "home"} - ${settings.company.name}`; });
onUpdate(settings, () => { setLocale(settings.locale); });
// for the test only
Object.assign(window, { app: { shop, settings, drafts, view, nav, i18nStore, shopHistory, server, json } });
