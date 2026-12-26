import { focus, history, listOf, mount, move, remove, saved, state } from "back";

const trip = saved("packing-list", { items: listOf({ id: "", name: "", packed: false }) });
const steps = history(trip);
const next = state({ name: "" });

function add() {
  const name = next.name.trim();
  if (name) trip.items.push({ id: crypto.randomUUID(), name, packed: false });
  next.name = "";
  focus("form input");
}

mount("#app", () => (
  <>
    <h1>Packing list</h1>
    <form onSubmit={add}>
      <input aria-label="New thing" data-testid="new-item" bind={() => next.name} />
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
        <li key={item.id} data-testid="item">
          <input
            type="checkbox"
            aria-label="Packed"
            data-testid="packed"
            bind={() => item.packed}
          />
          <input aria-label="Name" data-testid="name" bind={() => item.name} />
          <button data-testid="up" onClick={() => move(trip.items, item, -1)}>
            Up
          </button>
          <button data-testid="down" onClick={() => move(trip.items, item, 1)}>
            Down
          </button>
          <button data-testid="remove" onClick={() => remove(trip.items, item)}>
            Remove
          </button>
        </li>
      ))}
    </ul>
  </>
));
