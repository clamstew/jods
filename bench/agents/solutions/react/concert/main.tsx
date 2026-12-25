import { StrictMode, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { createRoot } from "react-dom/client";

type Piece = { id: string; title: string; player: string; minutes: string };

function moved<T>(all: T[], from: number, to: number) {
  const rest = all.toSpliced(from, 1);
  return rest.toSpliced(to, 0, all[from]);
}

function clock(minutes: number) {
  const two = (n: number) => String(n).padStart(2, "0");
  return `${two(Math.floor(minutes / 60) % 24)}:${two(minutes % 60)}`;
}

function App() {
  const [pieces, setPieces] = useState<Piece[]>([]);
  const [start, setStart] = useState("19:00");
  /** The keyboard has picked this piece up, and it was at this place. */
  const [picked, setPicked] = useState<{ id: string; from: number } | null>(null);
  const [said, setSaid] = useState("");
  /** The mouse drags this piece. The list shows it at its new place already. */
  const [dragged, setDragged] = useState<string | null>(null);
  const list = useRef<HTMLOListElement>(null);

  const change = (id: string, values: Partial<Piece>) =>
    setPieces((old) => old.map((piece) => (piece.id === id ? { ...piece, ...values } : piece)));

  useEffect(() => {
    if (!dragged) return;
    const before = pieces;
    const onMove = (event: PointerEvent) => {
      const items = [...list.current!.children].map((item) => item.getBoundingClientRect());
      const to = items.findIndex((box) => event.clientY >= box.top && event.clientY < box.bottom);
      if (to < 0) return;
      setPieces((old) => {
        const from = old.findIndex((piece) => piece.id === dragged);
        return from === to ? old : moved(old, from, to);
      });
    };
    const onUp = () => setDragged(null);
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setPieces(before);
      setDragged(null);
    };
    addEventListener("pointermove", onMove);
    addEventListener("pointerup", onUp);
    addEventListener("keydown", onKey);
    return () => {
      removeEventListener("pointermove", onMove);
      removeEventListener("pointerup", onUp);
      removeEventListener("keydown", onKey);
    };
  }, [dragged]);

  function onHandleKey(event: KeyboardEvent, { id, title }: Piece, at: number) {
    const place = (i: number) => `place ${i + 1} of ${pieces.length}`;
    if (event.key === " ") {
      event.preventDefault();
      setPicked(picked ? null : { id, from: at });
      setSaid(picked ? `Dropped ${title} at ${place(at)}` : `Picked up ${title}, ${place(at)}`);
      return;
    }
    if (!picked) return;
    if (event.key === "Escape") {
      setPieces(moved(pieces, at, picked.from));
      setPicked(null);
      setSaid(`Put ${title} back at ${place(picked.from)}`);
    }
    const by = { ArrowUp: -1, ArrowDown: 1 }[event.key];
    if (!by) return;
    event.preventDefault();
    const to = at + by;
    if (to < 0 || to >= pieces.length) return;
    setPieces(moved(pieces, at, to));
    setSaid(`${title} is now at ${place(to)}`);
  }

  const [hours, minutes] = (start || "00:00").split(":").map(Number);
  const times = [hours * 60 + minutes];
  for (const piece of pieces) times.push(times.at(-1)! + (Number(piece.minutes) || 0));

  return (
    <main>
      <AddForm onAdd={(piece) => setPieces((old) => [...old, piece])} />
      <p role="status">{said}</p>
      <div style={{ display: "flex", gap: "2rem" }}>
        <section>
          <h2 id="order">Order</h2>
          <ol ref={list} aria-labelledby="order">
            {pieces.map((piece, at) => (
              <li key={piece.id} style={{ opacity: dragged === piece.id ? 0.5 : 1 }}>
                <button
                  aria-pressed={picked?.id === piece.id}
                  style={{ touchAction: "none" }}
                  onPointerDown={() => setDragged(piece.id)}
                  onKeyDown={(event) => onHandleKey(event, piece, at)}
                >
                  Move
                </button>
                <label>
                  Title <input value={piece.title} onChange={(e) => change(piece.id, { title: e.target.value })} />
                </label>
                <label>
                  Player <input value={piece.player} onChange={(e) => change(piece.id, { player: e.target.value })} />
                </label>
                <label>
                  Minutes{" "}
                  <input
                    type="number"
                    value={piece.minutes}
                    onChange={(e) => change(piece.id, { minutes: e.target.value })}
                  />
                </label>
                <button onClick={() => setPieces((old) => old.filter(({ id }) => id !== piece.id))}>Remove</button>
              </li>
            ))}
          </ol>
        </section>
        <section>
          <h2 id="timetable">Timetable</h2>
          <label>
            Start of the concert <input type="time" value={start} onChange={(e) => setStart(e.target.value)} />
          </label>
          <table aria-labelledby="timetable">
            <tbody>
              {pieces.map(({ id, title, player }, at) => (
                <tr key={id}>
                  <th>{clock(times[at])}</th>
                  <td>
                    <input aria-label="Title" value={title} onChange={(e) => change(id, { title: e.target.value })} />
                  </td>
                  <td>
                    {player}
                    {player.trim() && pieces[at - 1]?.player.trim() === player.trim() && <em> No break</em>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>End: {clock(times.at(-1)!)}</p>
        </section>
      </div>
    </main>
  );
}

function AddForm({ onAdd }: { onAdd: (piece: Piece) => void }) {
  const empty = { title: "", player: "", minutes: "" };
  const [form, setForm] = useState(empty);
  const title = useRef<HTMLInputElement>(null);
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!form.title.trim() || !(Number(form.minutes) >= 1)) return;
    onAdd({ ...form, title: form.title.trim(), id: crypto.randomUUID() });
    setForm(empty);
    title.current?.focus();
  }
  return (
    <form onSubmit={submit}>
      <label>
        New title{" "}
        <input ref={title} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
      </label>
      <label>
        New player <input value={form.player} onChange={(e) => setForm({ ...form, player: e.target.value })} />
      </label>
      <label>
        New minutes{" "}
        <input type="number" value={form.minutes} onChange={(e) => setForm({ ...form, minutes: e.target.value })} />
      </label>
      <button>Add</button>
    </form>
  );
}

createRoot(document.querySelector("#app")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
