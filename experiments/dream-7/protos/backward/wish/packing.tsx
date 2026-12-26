import { history, listOf, page, saved, state } from "wish";

const trip = saved("packing-list", { items: listOf({ id: "", name: "", packed: false }) });
const steps = history(trip);
const next = state({ name: "" });

function add(event) {
  const name = next.name.trim();
  if (name) trip.items.push({ id: crypto.randomUUID(), name, packed: false });
  next.name = "";
  event.currentTarget.querySelector("input").focus();
}

page(() => (
  <>
    <h1>Packing list</h1>
    <form onSubmit={add}>
      <input aria-label="New thing" data-testid="new-item" bind={next.name} />
      <button data-testid="add">Add</button>
    </form>
    <p data-testid="left">{trip.items.filter((item) => !item.packed).length} left</p>
    <button data-testid="undo" disabled={!steps.canUndo} onClick={steps.undo}>
      Undo
    </button>
    <button data-testid="redo" disabled={!steps.canRedo} onClick={steps.redo}>
      Redo
    </button>
    <ul>
      {trip.items.map((item) => (
        <li data-testid="item">
          <input type="checkbox" aria-label="Packed" data-testid="packed" bind={item.packed} />
          <input aria-label="Name" data-testid="name" bind={item.name} />
          <button data-testid="up" onClick={() => trip.items.move(item, -1)}>Up</button>
          <button data-testid="down" onClick={() => trip.items.move(item, 1)}>Down</button>
          <button data-testid="remove" onClick={() => trip.items.remove(item)}>Remove</button>
        </li>
      ))}
    </ul>
  </>
));
