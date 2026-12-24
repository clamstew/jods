import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import {
  add, left, listHistory, move, page, remove, removePacked, visible,
  type Item,
} from "./state";

const form = store({ text: "" });
const value = (event: Event) => (event.target as HTMLInputElement).value;

class ItemRow extends JodsElement {
  static props = { item: null as Item | null };
  // The name while it is being typed. It is saved when the field is left.
  state = store({ draft: null as string | null });

  finish(item: Item) {
    const { draft } = this.state;
    if (draft !== null && draft !== item.name) item.name = draft;
    this.state.draft = null;
  }

  render({ item }: typeof ItemRow.props) {
    if (!item) return null;
    return html`
      <input
        type="checkbox"
        aria-label="Packed"
        data-testid="packed"
        .checked=${item.packed}
        @change=${() => (item.packed = !item.packed)}
      />
      <input
        aria-label="Name"
        data-testid="name"
        .value=${this.state.draft ?? item.name}
        @input=${(event: Event) => (this.state.draft = value(event))}
        @blur=${() => this.finish(item)}
      />
      <button data-testid="up" @click=${() => move(item.id, -1)}>Up</button>
      <button data-testid="down" @click=${() => move(item.id, 1)}>Down</button>
      <button data-testid="remove" @click=${() => remove(item.id)}>Remove</button>
    `;
  }
}
ItemRow.define("item-row");

class PackingList extends JodsElement {
  submit() {
    if (form.text.trim()) add(form.text.trim());
    form.text = "";
    this.querySelector<HTMLInputElement>("form input")!.focus();
  }

  render() {
    return html`
      <h1>Packing list</h1>
      <form @submit=${() => this.submit()}>
        <input
          aria-label="New thing"
          data-testid="new-item"
          .value=${form.text}
          @input=${(event: Event) => (form.text = value(event))}
        />
        <button data-testid="add">Add</button>
      </form>
      <p data-testid="left">${left()} left</p>
      <button data-testid="undo" ?disabled=${!listHistory.canBack} @click=${() => listHistory.back()}>
        Undo
      </button>
      <button data-testid="redo" ?disabled=${!listHistory.canForward} @click=${() => listHistory.forward()}>
        Redo
      </button>
      <button data-testid="remove-packed" @click=${removePacked}>Remove packed</button>
      <label>
        <input
          type="checkbox"
          data-testid="only-left"
          .checked=${page.onlyLeft}
          @change=${() => (page.onlyLeft = !page.onlyLeft)}
        />
        Only what is left
      </label>
      ${page.saveFailed && html`<p data-testid="save-warning">The list could not be saved.</p>`}
      <ul>
        ${visible().map(
          (item) => html`<li key=${item.id} data-testid="item">
            <item-row .item=${item}></item-row>
          </li>`
        )}
      </ul>
    `;
  }
}
PackingList.define("packing-list");

document.querySelector("#app")!.append(document.createElement("packing-list"));
