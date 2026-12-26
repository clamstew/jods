import { bind, html, keep, show } from "plain";

const example = { id: "", name: "", packed: false };
type Item = typeof example;

const list = { items: [] as Item[] };
const saved = keep(list, "packing-list", { undo: true, like: { items: [example] } });
const form = { text: "", onlyLeft: false };

const visible = () => list.items.filter((item) => !form.onlyLeft || !item.packed);

function add(event: Event) {
  const name = form.text.trim();
  if (name) list.items.push({ id: crypto.randomUUID(), name, packed: false });
  form.text = "";
  (event.currentTarget as HTMLFormElement).querySelector("input")!.focus();
}

function move(item: Item, by: 1 | -1) {
  const shown = visible();
  const other = shown[shown.indexOf(item) + by];
  if (!other) return;
  const to = list.items.indexOf(other);
  list.items.splice(list.items.indexOf(item), 1);
  list.items.splice(to, 0, item);
}

const remove = (item: Item) => list.items.splice(list.items.indexOf(item), 1);

const removePacked = () => (list.items = list.items.filter((item) => !item.packed));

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
    <button data-testid="remove" @click=${() => remove(item)}>Remove</button>
  </li>
`;

const app = () => html`
  <h1>Packing list</h1>
  <form @submit=${add}>
    <input aria-label="New thing" data-testid="new-item" value=${bind(form, "text")} />
    <button data-testid="add">Add</button>
  </form>
  <p data-testid="left">${list.items.filter((item) => !item.packed).length} left</p>
  <label>
    <input type="checkbox" data-testid="only-left" checked=${bind(form, "onlyLeft")} />
    Show only what is left
  </label>
  <button data-testid="remove-packed" @click=${removePacked}>Remove what is packed</button>
  ${saved.error && html`<p data-testid="save-warning">The list cannot be saved right now.</p>`}
  <button data-testid="undo" disabled=${!saved.canUndo} @click=${saved.undo}>Undo</button>
  <button data-testid="redo" disabled=${!saved.canRedo} @click=${saved.redo}>Redo</button>
  <ul>
    ${visible().map(row)}
  </ul>
`;

show("#app", app);
