import { html, nothing, render } from "lit-html";
import { live } from "lit-html/directives/live.js";
import { repeat } from "lit-html/directives/repeat.js";

type Item = { id: string; name: string; packed: boolean };
const KEY = "packing-list";

function load(): Item[] {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    if (!Array.isArray(saved)) return [];
    return saved.filter(
      (item) =>
        typeof item?.id === "string" &&
        typeof item.name === "string" &&
        typeof item.packed === "boolean"
    );
  } catch {
    return [];
  }
}

const state = {
  items: load(),
  past: [] as Item[][],
  future: [] as Item[][],
  text: "",
  // The name while it is being typed. It is saved when the field is left.
  onlyLeft: false,
  saveFailed: false,
  draft: null as { id: string; name: string } | null,
};

function show(items: Item[]) {
  state.items = items;
  try {
    localStorage.setItem(KEY, JSON.stringify(items));
    state.saveFailed = false;
  } catch {
    state.saveFailed = true;
  }
  update();
}

function change(items: Item[]) {
  state.past.push(state.items);
  state.future = [];
  show(items);
}

function edit(id: string, values: Partial<Item>) {
  change(state.items.map((item) => (item.id === id ? { ...item, ...values } : item)));
}

const unpacked = () => state.items.filter((item) => !item.packed);
const visible = () => (state.onlyLeft ? unpacked() : state.items);

function removePacked() {
  if (unpacked().length < state.items.length) change(unpacked());
}

/** Moves a thing past the next one that is visible. */
function move(event: Event, id: string, by: 1 | -1) {
  const items = [...state.items];
  const from = items.findIndex((item) => item.id === id);
  const shown = visible();
  const other = shown[shown.findIndex((item) => item.id === id) + by];
  if (!other) return;
  const to = items.indexOf(other);
  items.splice(to, 0, ...items.splice(from, 1));
  const button = event.currentTarget as HTMLElement;
  change(items);
  button.focus(); // a row that moves in the page loses it
}

function undo() {
  const before = state.past.pop();
  if (!before) return;
  state.future.push(state.items);
  show(before);
}

function redo() {
  const after = state.future.pop();
  if (!after) return;
  state.past.push(state.items);
  show(after);
}

function submit(event: SubmitEvent) {
  event.preventDefault();
  const name = state.text.trim();
  state.text = "";
  if (name) change([...state.items, { id: crypto.randomUUID(), name, packed: false }]);
  else update();
  (event.currentTarget as HTMLFormElement).querySelector("input")!.focus();
}

function finishName(item: Item) {
  const { draft } = state;
  state.draft = null;
  if (draft && draft.name !== item.name) edit(item.id, { name: draft.name });
  else update();
}

const value = (event: Event) => (event.target as HTMLInputElement).value;

const row = (item: Item) => html`
  <li data-testid="item">
    <input
      type="checkbox"
      aria-label="Packed"
      data-testid="packed"
      .checked=${live(item.packed)}
      @change=${() => edit(item.id, { packed: !item.packed })}
    />
    <input
      aria-label="Name"
      data-testid="name"
      .value=${live(state.draft?.id === item.id ? state.draft.name : item.name)}
      @input=${(event: Event) => (state.draft = { id: item.id, name: value(event) })}
      @blur=${() => finishName(item)}
    />
    <button data-testid="up" @click=${(event: Event) => move(event, item.id, -1)}>Up</button>
    <button data-testid="down" @click=${(event: Event) => move(event, item.id, 1)}>Down</button>
    <button
      data-testid="remove"
      @click=${() => change(state.items.filter((other) => other.id !== item.id))}
    >
      Remove
    </button>
  </li>
`;

const app = () => html`
  <h1>Packing list</h1>
  <form @submit=${submit}>
    <input
      aria-label="New thing"
      data-testid="new-item"
      .value=${live(state.text)}
      @input=${(event: Event) => (state.text = value(event))}
    />
    <button data-testid="add">Add</button>
  </form>
  <p data-testid="left">${unpacked().length} left</p>
  <button data-testid="undo" ?disabled=${!state.past.length} @click=${undo}>Undo</button>
  <button data-testid="redo" ?disabled=${!state.future.length} @click=${redo}>Redo</button>
  <button data-testid="remove-packed" @click=${removePacked}>Remove packed</button>
  <label>
    <input
      type="checkbox"
      data-testid="only-left"
      .checked=${live(state.onlyLeft)}
      @change=${() => {
        state.onlyLeft = !state.onlyLeft;
        update();
      }}
    />
    Only what is left
  </label>
  ${state.saveFailed ? html`<p data-testid="save-warning">The list could not be saved.</p>` : nothing}
  <ul>
    ${repeat(visible(), (item) => item.id, row)}
  </ul>
`;

function update() {
  render(app(), document.querySelector<HTMLElement>("#app")!);
}

addEventListener("storage", (event) => {
  if (event.key !== KEY && event.key !== null) return;
  state.items = load();
  update();
});
update();
