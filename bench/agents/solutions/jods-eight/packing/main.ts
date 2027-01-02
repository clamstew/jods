import { computed, define, html, listOf, store } from "jods/web";
import { history } from "jods/history";
import { persist } from "jods/live";

const trip = store({
  items: listOf({ name: "", packed: false }),
  left: computed((): number => trip.items.filter((item) => !item.packed).length),
});
type Item = (typeof trip.items)[number];
persist(trip, "packing-list");
const steps = history(trip, { maxEntries: 1000 });
const form = store({ text: "" });
const text = (event: Event) => (event.target as HTMLInputElement).value;

function add(event: Event) {
  const name = form.text.trim();
  if (name) trip.items.push({ name });
  form.text = "";
  (event.target as HTMLFormElement).querySelector("input")!.focus();
}

function move(item: Item, by: number) {
  const from = trip.items.indexOf(item), to = from + by;
  if (to < 0 || to >= trip.items.length) return;
  trip.items.splice(from, 1);
  trip.items.splice(to, 0, item);
}

const row = (item: Item) => html`
  <li key=${item.id} data-testid="item">
    <input type="checkbox" aria-label="Packed" data-testid="packed" .checked=${item.packed} @change=${() => (item.packed = !item.packed)} />
    <input aria-label="Name" data-testid="name" .value=${item.name} @input=${(event: Event) => (item.name = text(event))} />
    <button data-testid="up" @click=${() => move(item, -1)}>Up</button>
    <button data-testid="down" @click=${() => move(item, 1)}>Down</button>
    <button data-testid="remove" @click=${() => (trip.items = trip.items.filter((other) => other !== item))}>Remove</button>
  </li>`;

define("packing-list", () => html`
  <h1>Packing list</h1>
  <form @submit=${add}>
    <input aria-label="New thing" data-testid="new-item" .value=${form.text} @input=${(event: Event) => (form.text = text(event))} />
    <button data-testid="add">Add</button>
  </form>
  <p data-testid="left">${trip.left} left</p>
  <button data-testid="undo" ?disabled=${!steps.canUndo} @click=${() => steps.undo()}>Undo</button>
  <button data-testid="redo" ?disabled=${!steps.canRedo} @click=${() => steps.redo()}>Redo</button>
  <ul>${trip.items.map(row)}</ul>
`);

document.querySelector("#app")!.append(document.createElement("packing-list"));
