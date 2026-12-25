import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import {
  addChild, balance, family, removeEntry, saveEntry, together,
  type Child, type Entry,
} from "./family";

const place = store({ hash: location.hash });
addEventListener("hashchange", () => (place.hash = location.hash));

const value = (event: Event) => (event.target as HTMLInputElement).value;
const money = (cents: number) => `${cents < 0 ? "-" : ""}$${(Math.abs(cents) / 100).toFixed(2)}`;

class AllChildren extends JodsElement {
  state = store({ name: "" });

  render() {
    return html`
      <h1>Pocket money</h1>
      <ul aria-label="Children">
        ${family.children.map(
          (child) => html`<li key=${child.id}>
            <a href="#/child/${child.id}">${child.name}</a> ${money(balance(child))}
          </li>`
        )}
      </ul>
      <p>All together: ${money(together())}</p>
      <form
        @submit=${() => {
          if (addChild(this.state.name.trim())) this.state.name = "";
        }}
      >
        <label>
          New child
          <input .value=${this.state.name} @input=${(event: Event) => (this.state.name = value(event))} />
        </label>
        <button>Add</button>
      </form>
    `;
  }
}
AllChildren.define("all-children");

class OneChild extends JodsElement {
  static props = { child: null as Child | null };

  render({ child }: typeof OneChild.props) {
    if (!child) return null;
    return html`
      <h1>${child.name}</h1>
      <p>Balance: ${money(balance(child))}</p>
      <p><a href="#/child/${child.id}/new">New entry</a></p>
      <ul aria-label="Entries">
        ${child.entries.map(
          (entry) => html`<li key=${entry.id}>
            ${entry.what} ${entry.amount > 0 && "+"}${money(entry.amount)}
            <a href="#/child/${child.id}/entry/${entry.id}">Change</a>
            <button @click=${() => removeEntry(child, entry)}>Remove</button>
          </li>`
        )}
      </ul>
    `;
  }
}
OneChild.define("one-child");

class EntryForm extends JodsElement {
  static props = { child: null as Child | null, entry: undefined as Entry | undefined };
  state = store({ spends: false, what: "", amount: "", wrong: false });

  onconnect() {
    const { entry } = this as unknown as typeof EntryForm.props;
    if (!entry) return;
    this.state.spends = entry.amount < 0;
    this.state.what = entry.what;
    this.state.amount = (Math.abs(entry.amount) / 100).toFixed(2);
  }

  save(child: Child, entry?: Entry) {
    const { state } = this;
    const cents = Math.round(Number(state.amount) * 100);
    state.wrong = !state.what.trim() || !(cents > 0);
    if (state.wrong) return;
    saveEntry(child, entry, state.what.trim(), state.spends ? -cents : cents);
    this.leave(child);
  }

  /** The form does not stay in the history of the browser. */
  leave(child: Child) {
    location.replace(`#/child/${child.id}`);
  }

  render({ child, entry }: typeof EntryForm.props) {
    if (!child) return null;
    const { state } = this;
    const kind = (label: string, spends: boolean) => html`
      <label>
        <input type="radio" name="kind" .checked=${state.spends === spends} @change=${() => (state.spends = spends)} />
        ${label}
      </label>
    `;
    return html`
      <h1>${child.name}: ${entry ? "change an entry" : "new entry"}</h1>
      <form @submit=${() => this.save(child, entry)}>
        ${kind("Gets", false)} ${kind("Spends", true)}
        <label>What for <input .value=${state.what} @input=${(event: Event) => (state.what = value(event))} /></label>
        <label>Amount <input .value=${state.amount} @input=${(event: Event) => (state.amount = value(event))} /></label>
        ${state.wrong && html`<strong>Please fill in both fields</strong>`}
        <button>Save</button>
        <button type="button" @click=${() => this.leave(child)}>Cancel</button>
      </form>
    `;
  }
}
EntryForm.define("entry-form");

class PocketMoney extends JodsElement {
  view(path: string) {
    const [, childId, rest] = /^child\/([^/]+)(?:\/(.+))?$/.exec(path) ?? [];
    const child = family.children.find(({ id }) => id === childId);
    if (!child) return html`<p>There is nothing here</p>`;
    if (!rest) return html`<one-child key=${path} .child=${child}></one-child>`;
    const entry = child.entries.find(({ id }) => rest === `entry/${id}`);
    if (!entry && rest !== "new") return html`<p>There is nothing here</p>`;
    // The key makes a new form for another address.
    return html`<entry-form key=${path} .child=${child} .entry=${entry}></entry-form>`;
  }

  render() {
    const path = place.hash.replace(/^#?\/?/, "");
    if (!path) return html`<all-children></all-children>`;
    return html`<p><a href="#/">All children</a></p>
      ${[this.view(path)]}`;
  }
}
PocketMoney.define("pocket-money");

document.querySelector("#app")!.append(document.createElement("pocket-money"));
