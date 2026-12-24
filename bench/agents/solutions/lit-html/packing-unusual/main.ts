// Correct, but built in another way than packing/: one key in localStorage for each thing, news for
// other tabs through a BroadcastChannel, steps as functions, undo that survives a reload, no <form>.
import { html, render } from "lit-html";
import { createRef, ref } from "lit-html/directives/ref.js";
import { repeat } from "lit-html/directives/repeat.js";

type Thing = { name: string; packed: boolean };
type Snapshot = { order: string[]; things: Record<string, Thing> };

const channel = new BroadcastChannel("trip");
const field = createRef<HTMLInputElement>();

function read<T>(key: string, right: (value: any) => boolean, otherwise: T): T {
  try {
    const value = JSON.parse(localStorage[key]);
    return right(value) ? value : otherwise;
  } catch {
    return otherwise;
  }
}
function write(key: string, value: unknown) {
  try {
    localStorage[key] = JSON.stringify(value);
  } catch {
    // No room: this page goes on with what it has.
  }
}
const isSnapshot = (value: any) => Array.isArray(value?.order) && !!value.things;
const isSteps = (value: any) => Array.isArray(value) && value.every(isSnapshot);

function readTrip(): Snapshot {
  const things: Record<string, Thing> = {};
  const order = read<string[]>("trip", Array.isArray, []).filter((id) => {
    const thing = read<Thing | null>(`trip/${id}`, (value) => typeof value?.name === "string", null);
    if (thing) things[id] = thing;
    return thing;
  });
  return { order, things };
}

let trip = readTrip();
let undoSteps = read<Snapshot[]>("trip-undo", isSteps, []);
let redoSteps: Snapshot[] = [];

function put(next: Snapshot) {
  for (const id of trip.order) if (!next.things[id]) localStorage.removeItem(`trip/${id}`);
  for (const id of next.order) if (next.things[id] !== trip.things[id]) write(`trip/${id}`, next.things[id]);
  write("trip", next.order);
  write("trip-undo", undoSteps.slice(-20));
  trip = next;
  channel.postMessage(next);
  draw();
}
function step(order: string[], things = trip.things) {
  undoSteps.push(trip);
  redoSteps = [];
  put({ order, things: Object.fromEntries(order.map((id) => [id, things[id]])) });
}
function go(from: Snapshot[], to: Snapshot[]) {
  const next = from.pop();
  if (!next) return;
  to.push(trip);
  put(next);
}
const edit = (id: string, part: Partial<Thing>) =>
  step(trip.order, { ...trip.things, [id]: { ...trip.things[id], ...part } });

function swap(event: Event, at: number, other: number) {
  const button = event.currentTarget as HTMLButtonElement;
  const order = [...trip.order];
  [order[at], order[other]] = [order[other], order[at]];
  step(order);
  button.focus();
}
function add() {
  const name = field.value!.value.trim();
  field.value!.value = "";
  field.value!.focus();
  if (!name) return;
  const id = `${Date.now()}-${Math.random()}`;
  step([...trip.order, id], { ...trip.things, [id]: { name, packed: false } });
}

const line = (id: string, at: number) => html`
  <tr data-testid="item">
    <td><button data-testid="remove" title="Remove" @click=${() => step(trip.order.filter((other) => other !== id))}>×</button></td>
    <td>
      <button data-testid="up" ?disabled=${at === 0} @click=${(e: Event) => swap(e, at, at - 1)}>↑</button>
      <button data-testid="down" ?disabled=${at === trip.order.length - 1} @click=${(e: Event) => swap(e, at, at + 1)}>↓</button>
    </td>
    <td><input data-testid="name" .value=${trip.things[id].name} @change=${(e: Event) => edit(id, { name: (e.target as HTMLInputElement).value })} /></td>
    <td><input type="checkbox" data-testid="packed" .checked=${trip.things[id].packed} @change=${(e: Event) => edit(id, { packed: (e.target as HTMLInputElement).checked })} /></td>
  </tr>
`;

function draw() {
  const left = trip.order.filter((id) => !trip.things[id].packed).length;
  render(
    html`
      <table>
        <tbody>${repeat(trip.order, (id) => id, line)}</tbody>
      </table>
      <strong data-testid="left">${left} left</strong>
      <input ${ref(field)} data-testid="new-item" @keydown=${(e: KeyboardEvent) => e.key === "Enter" && add()} />
      <button data-testid="add" @click=${add}>Put on the list</button>
      <button data-testid="undo" ?disabled=${undoSteps.length === 0} @click=${() => go(undoSteps, redoSteps)}>Back</button>
      <button data-testid="redo" ?disabled=${redoSteps.length === 0} @click=${() => go(redoSteps, undoSteps)}>Again</button>
    `,
    document.body
  );
}

channel.onmessage = ({ data }) => {
  trip = data;
  draw();
};
draw();
