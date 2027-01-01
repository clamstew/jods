import { json, store } from "jods";
import { define, JodsElement } from "jods/element";
import { html } from "jods/html";
import { t } from "./i18n.js";
import { exportText, importText, notify, settings } from "./stores.js";
import { error } from "./ui.js";

const transfer = store({ text: "", problem: "" });

class SettingsForm extends JodsElement {
  save(form) {
    const data = new FormData(form);
    settings.company.name = data.get("company").trim();
    settings.company.vat = data.get("vat");
    settings.perPage = Number(data.get("perPage"));
    settings.currency = data.get("currency");
    settings.showNet = form.elements.showNet.checked;
    form.reset();
    notify(t("saved"));
  }
  render() {
    return html`<form class="settings" @submit=${e => this.save(e.target)}>
      <label>${t("field.name")} <input name="company" value=${settings.company.name} /></label>
      <label>VAT <input name="vat" value=${settings.company.vat} /></label>
      <select name="perPage">${[3, 5, 10].map(n => html`<option ?selected=${n === settings.perPage}>${n}</option>`)}</select>
      <select name="currency">${["EUR", "USD", "JPY"].map(c => html`<option ?selected=${c === settings.currency}>${c}</option>`)}</select>
      <input type="checkbox" name="showNet" ?checked=${settings.showNet} />
      <button class="save">${t("act.save")}</button> <button type="reset" class="reset">${t("act.cancel")}</button></form>`;
  }
}
SettingsForm.define("settings-form");

class TagList extends JodsElement {
  state = store({ text: "" });
  add() {
    const tag = this.state.text.trim();
    if (tag && !settings.tags.includes(tag)) settings.tags.push(tag);
    this.state.text = "";
  }
  render({ state }) {
    return html`<ul class="tags">${settings.tags.map((tag, i) => html`<li key=${tag}>${tag} <button class="x" @click=${() => settings.tags.splice(i, 1)}>×</button></li>`)}</ul>
      <form class="tag" @submit=${() => this.add()}><input .value=${state.text} @input=${e => state.text = e.target.value} /><button>+</button></form>`;
  }
}
TagList.define("tag-list");

define("import-export", () => html`<section class="transfer">
  <button class="export" @click=${() => transfer.text = exportText()}>Export</button>
  <textarea .value=${transfer.text} @input=${e => transfer.text = e.target.value}></textarea>
  <button class="import" @click=${() => {
    try { importText(transfer.text); transfer.problem = ""; } catch { transfer.problem = "wrong"; }
  }}>Import</button>
  <input type="file" class="from-file" @change=${async e => { const file = e.target.files[0]; if (file) transfer.text = await file.text(); }} />
  ${error(transfer.problem)}</section>`);

export const pickLocale = code => { settings.locale = code; };
export const settingsPage = () => html`<main><h1>${t("nav.settings")}</h1><settings-form></settings-form>
  <fieldset class="theme">${["light", "dark"].map(th => html`<label><input type="radio" name="theme" .checked=${settings.theme === th} @change=${() => settings.theme = th} />${th}</label>`)}</fieldset>
  <tag-list></tag-list><import-export></import-export></main>`;
export const logSettings = () => console.log(json(settings));
