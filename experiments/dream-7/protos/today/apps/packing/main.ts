import { batch, bind, history, html, listOf, mount, saved, store } from "jods/web";

const trip = saved("packing-list", { items: listOf({ id: "", name: "", packed: false }) });
type Item = (typeof trip.items)[number];

const steps = history(trip, { maxEntries: 1000 });
const next = store({ name: "" });

function add(event: Event) {
  const name = next.name.trim();
  if (name) trip.items.push({ id: crypto.randomUUID(), name, packed: false });
  next.name = "";
  (event.currentTarget as HTMLFormElement).querySelector("input")!.focus();
}

function move(item: Item, by: 1 | -1) {
  const from = trip.items.indexOf(item);
  const to = from + by;
  if (to < 0 || to >= trip.items.length) return;
  batch(trip, () => trip.items.splice(to, 0, ...trip.items.splice(from, 1)));
}

const row = (item: Item) => html`
  <li key=${item.id} data-testid="item">
    <input
      type="checkbox"
      aria-label="Packed"
      data-testid="packed"
      checked=${bind(item, "packed")}
    />
    <input aria-label="Name" data-testid="name" value=${bind(item, "name")} />
    <button data-testid="up" @click=${() => move(item, -1)}>Up</button>
    <button data-testid="down" @click=${() => move(item, 1)}>Down</button>
    <button data-testid="remove" @click=${() => trip.items.splice(trip.items.indexOf(item), 1)}>
      Remove
    </button>
  </li>
`;

mount(
  "#app",
  () => html`
    <h1>Packing list</h1>
    <form @submit=${add}>
      <input aria-label="New thing" data-testid="new-item" value=${bind(next, "name")} />
      <button data-testid="add">Add</button>
    </form>
    <p data-testid="left">${trip.items.filter((item) => !item.packed).length} left</p>
    <button data-testid="undo" ?disabled=${!steps.canUndo} @click=${() => steps.undo()}>
      Undo
    </button>
    <button data-testid="redo" ?disabled=${!steps.canRedo} @click=${() => steps.redo()}>
      Redo
    </button>
    <ul>
      ${trip.items.map(row)}
    </ul>
  `
);
