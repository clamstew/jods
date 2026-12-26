import { draw, history, html, save, state } from "record";

type Item = { name: string; packed: boolean };

const list = state({ items: [] as Item[] });
save(list, "packing-list");
const steps = history(list);
const form = state({ text: "" });

const value = (event: Event) => (event.target as HTMLInputElement).value;

function add(event: Event) {
  const name = form.text.trim();
  if (name) list.items.push({ name, packed: false });
  form.text = "";
  (event.target as HTMLFormElement).querySelector("input")!.focus();
}

function move(item: Item, by: 1 | -1) {
  const from = list.items.indexOf(item);
  const to = from + by;
  if (to < 0 || to >= list.items.length) return;
  list.items.splice(from, 1);
  list.items.splice(to, 0, item);
}

const row = (item: Item) => html`
  <li key=${item} data-testid="item">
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
      .value=${item.name}
      @input=${(event: Event) => (item.name = value(event))}
    />
    <button data-testid="up" @click=${() => move(item, -1)}>Up</button>
    <button data-testid="down" @click=${() => move(item, 1)}>Down</button>
    <button
      data-testid="remove"
      @click=${() => (list.items = list.items.filter((other) => other !== item))}
    >
      Remove
    </button>
  </li>
`;

draw(() => html`
  <h1>Packing list</h1>
  <form @submit=${add}>
    <input
      aria-label="New thing"
      data-testid="new-item"
      .value=${form.text}
      @input=${(event: Event) => (form.text = value(event))}
    />
    <button data-testid="add">Add</button>
  </form>
  <p data-testid="left">${list.items.filter((item) => !item.packed).length} left</p>
  <button data-testid="undo" ?disabled=${!steps.canUndo} @click=${steps.undo}>Undo</button>
  <button data-testid="redo" ?disabled=${!steps.canRedo} @click=${steps.redo}>Redo</button>
  <ul>
    ${list.items.map(row)}
  </ul>
`);
