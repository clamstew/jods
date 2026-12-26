import { bind, each, html, page } from "jods";
import { history } from "jods/history";
import { saved } from "jods/saved";

type Item = { id: string; name: string; packed: boolean };

const isItem = (item: any) =>
  typeof item?.id === "string" && typeof item.name === "string" && typeof item.packed === "boolean";

const list = saved("packing-list", { items: [] as Item[] }, (data) => data.items.every(isItem));
const steps = history(list);
const draft = { name: "" };
const left = () => list.items.filter((item) => !item.packed).length;

function add() {
  const name = draft.name.trim();
  if (name) list.items.push({ id: crypto.randomUUID(), name, packed: false });
  draft.name = "";
  document.getElementById("new-item")!.focus();
}

function remove(item: Item) {
  list.items.splice(list.items.indexOf(item), 1);
}

function move(item: Item, by: 1 | -1) {
  const from = list.items.indexOf(item);
  const to = from + by;
  if (to < 0 || to >= list.items.length) return;
  list.items.splice(from, 1);
  list.items.splice(to, 0, item);
}

page(
  () => html`
    <h1>Packing list</h1>
    <form @submit=${add}>
      <input id="new-item" aria-label="New thing" data-testid="new-item" ${bind(draft, "name")} />
      <button data-testid="add">Add</button>
    </form>
    <p data-testid="left">${left()} left</p>
    <button data-testid="undo" ?disabled=${!steps.canUndo()} @click=${steps.undo}>Undo</button>
    <button data-testid="redo" ?disabled=${!steps.canRedo()} @click=${steps.redo}>Redo</button>
    <ul>
      ${each(
        list.items,
        (item) => html`
          <li data-testid="item">
            <input
              type="checkbox"
              aria-label="Packed"
              data-testid="packed"
              ${bind(item, "packed")}
            />
            <input aria-label="Name" data-testid="name" ${bind.lazy(item, "name")} />
            <button data-testid="up" @click=${() => move(item, -1)}>Up</button>
            <button data-testid="down" @click=${() => move(item, 1)}>Down</button>
            <button data-testid="remove" @click=${() => remove(item)}>Remove</button>
          </li>
        `
      )}
    </ul>
  `
);
