import { render, type TargetedMouseEvent } from "preact";
import { useRef, useState } from "preact/hooks";
import {
  add, edit, future, left, move, onlyLeft, past, redo, remove, removePacked, saveFailed, undo, visible,
  type Item,
} from "./state";

function Row({ item }: { item: Item }) {
  // The name while it is being typed. It is saved when the field is left.
  const [draft, setDraft] = useState<string | null>(null);

  function finish() {
    if (draft !== null && draft !== item.name) edit(item.id, { name: draft });
    setDraft(null);
  }

  function moveBy(event: TargetedMouseEvent<HTMLButtonElement>, by: 1 | -1) {
    const button = event.currentTarget;
    move(item.id, by);
    // A row that moves in the page loses the focus.
    setTimeout(() => button.focus());
  }

  return (
    <li data-testid="item">
      <input
        type="checkbox"
        aria-label="Packed"
        data-testid="packed"
        checked={item.packed}
        onChange={(event) => edit(item.id, { packed: event.currentTarget.checked })}
      />
      <input
        aria-label="Name"
        data-testid="name"
        value={draft ?? item.name}
        onInput={(event) => setDraft(event.currentTarget.value)}
        onBlur={finish}
      />
      <button data-testid="up" onClick={(event) => moveBy(event, -1)}>Up</button>
      <button data-testid="down" onClick={(event) => moveBy(event, 1)}>Down</button>
      <button data-testid="remove" onClick={() => remove(item.id)}>Remove</button>
    </li>
  );
}

function App() {
  const [text, setText] = useState("");
  const field = useRef<HTMLInputElement>(null);

  function submit(event: Event) {
    event.preventDefault();
    if (text.trim()) add(text.trim());
    setText("");
    field.current?.focus();
  }

  return (
    <main>
      <h1>Packing list</h1>
      <form onSubmit={submit}>
        <input
          ref={field}
          aria-label="New thing"
          data-testid="new-item"
          value={text}
          onInput={(event) => setText(event.currentTarget.value)}
        />
        <button data-testid="add">Add</button>
      </form>
      <p data-testid="left">{left} left</p>
      <button data-testid="undo" disabled={!past.value.length} onClick={undo}>Undo</button>
      <button data-testid="redo" disabled={!future.value.length} onClick={redo}>Redo</button>
      <button data-testid="remove-packed" onClick={removePacked}>Remove packed</button>
      <label>
        <input
          type="checkbox"
          data-testid="only-left"
          checked={onlyLeft}
          onChange={(event) => (onlyLeft.value = event.currentTarget.checked)}
        />
        Only what is left
      </label>
      {saveFailed.value && <p data-testid="save-warning">The list could not be saved.</p>}
      <ul>
        {visible.value.map((item) => (
          <Row key={item.id} item={item} />
        ))}
      </ul>
    </main>
  );
}

render(<App />, document.querySelector("#app")!);
