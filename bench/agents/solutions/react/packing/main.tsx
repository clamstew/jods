import { useRef, useState, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import { add, edit, move, redo, remove, undo, useList, type Item } from "./state";

function Row({ item }: { item: Item }) {
  // The name while it is being typed. It is saved when the field is left.
  const [draft, setDraft] = useState<string | null>(null);

  function finish() {
    if (draft !== null && draft !== item.name) edit(item.id, { name: draft });
    setDraft(null);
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
        onChange={(event) => setDraft(event.currentTarget.value)}
        onBlur={finish}
      />
      <button data-testid="up" onClick={() => move(item.id, -1)}>Up</button>
      <button data-testid="down" onClick={() => move(item.id, 1)}>Down</button>
      <button data-testid="remove" onClick={() => remove(item.id)}>Remove</button>
    </li>
  );
}

function App() {
  const { items, past, future } = useList();
  const [text, setText] = useState("");
  const field = useRef<HTMLInputElement>(null);

  function submit(event: FormEvent) {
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
          onChange={(event) => setText(event.currentTarget.value)}
        />
        <button data-testid="add">Add</button>
      </form>
      <p data-testid="left">{items.filter((item) => !item.packed).length} left</p>
      <button data-testid="undo" disabled={!past.length} onClick={undo}>Undo</button>
      <button data-testid="redo" disabled={!future.length} onClick={redo}>Redo</button>
      <ul>
        {items.map((item) => (
          <Row key={item.id} item={item} />
        ))}
      </ul>
    </main>
  );
}

createRoot(document.querySelector("#app")!).render(<App />);
