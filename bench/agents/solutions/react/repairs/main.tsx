import { StrictMode, useEffect, useReducer, useRef, useState } from "react";
import { createRoot } from "react-dom/client";

type Request = { id: string; title: string; flat: number; done: boolean; note: string };
type Page = { requests: Request[]; more: boolean; open: number };
type Show = "open" | "done" | "all";

type State = {
  requests: Request[];
  open: number | null;
  more: boolean;
  /** The number of the attempt to load, 1 to 3. 0 when nothing is loading, 4 after the last failure. */
  attempt: number;
};
type Action =
  | { type: "load" }
  | { type: "loaded"; page: Page }
  | { type: "failed" }
  | { type: "done"; id: string; done: boolean };

const initial: State = { requests: [], open: null, more: false, attempt: 1 };

function reduce(state: State, action: Action): State {
  switch (action.type) {
    case "load":
      return { ...state, attempt: 1 };
    case "loaded": {
      const { requests, more, open } = action.page;
      return { requests: [...state.requests, ...requests], more, open, attempt: 0 };
    }
    case "failed":
      return { ...state, attempt: state.attempt + 1 };
    case "done":
      return {
        ...state,
        open: (state.open ?? 0) + (action.done ? -1 : 1),
        requests: state.requests.map((request) =>
          request.id === action.id ? { ...request, done: action.done } : request
        ),
      };
  }
}

async function patch(id: string, change: Partial<Request>): Promise<string | null> {
  try {
    const response = await fetch(`/api/requests/${id}`, { method: "PATCH", body: JSON.stringify(change) });
    if (response.ok) return null;
    return (await response.json()).error ?? "Could not be saved";
  } catch {
    return "Could not be saved";
  }
}

const pauses = [0, 0, 1000, 3000];

function List({ show, onCount }: { show: Show; onCount: (open: number) => void }) {
  const [{ requests, open, more, attempt }, dispatch] = useReducer(reduce, initial);
  const loading = attempt >= 1 && attempt <= 3;
  const before = requests.at(-1)?.id;

  useEffect(() => {
    if (!loading) return;
    const controller = new AbortController();
    const { signal } = controller;
    const timer = setTimeout(async () => {
      try {
        const query = new URLSearchParams(before ? { show, before } : { show });
        const response = await fetch(`/api/requests?${query}`, { signal });
        if (!response.ok) throw new Error();
        const page: Page = await response.json();
        if (!signal.aborted) dispatch({ type: "loaded", page });
      } catch {
        if (!signal.aborted) dispatch({ type: "failed" });
      }
    }, pauses[attempt]);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [loading, attempt, show, before]);

  useEffect(() => {
    if (open !== null) onCount(open);
  }, [open]);

  return (
    <>
      <ul aria-label="Requests">
        {requests.map((request) => (
          <Row key={request.id} request={request} onDone={(id, done) => dispatch({ type: "done", id, done })} />
        ))}
      </ul>
      {loading && <p>Loading</p>}
      {!attempt && !requests.length && <p>No requests</p>}
      {attempt === 4 && <p>The list could not be loaded</p>}
      {attempt === 4 && <button onClick={() => dispatch({ type: "load" })}>Try again</button>}
      {more && attempt !== 4 && (
        <button disabled={loading} onClick={() => dispatch({ type: "load" })}>
          Load more
        </button>
      )}
    </>
  );
}

function Row({ request, onDone }: { request: Request; onDone: (id: string, done: boolean) => void }) {
  const { id, title, flat, done } = request;
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState(request.note);
  const [message, setMessage] = useState<string | null>(null);
  const saved = useRef(request.note);

  async function toggle() {
    setSaving(true);
    setMessage(null);
    onDone(id, !done);
    const failure = await patch(id, { done: !done });
    setSaving(false);
    if (failure) {
      setMessage(failure);
      onDone(id, done);
    }
  }
  async function saveNote() {
    const before = saved.current;
    if (note === before) return;
    saved.current = note;
    setMessage(null);
    const failure = await patch(id, { note });
    if (failure) {
      saved.current = before;
      setMessage(failure);
    }
  }

  return (
    <li>
      <h2>{title}</h2>
      <p>Flat {flat}</p>
      <input
        aria-label="Note"
        value={note}
        onChange={(event) => setNote(event.target.value)}
        onBlur={saveNote}
        onKeyDown={(event) => event.key === "Enter" && saveNote()}
      />
      <button disabled={saving} onClick={toggle}>
        {done ? "Open again" : "Done"}
      </button>
      {message && <p>{message}</p>}
    </li>
  );
}

function App() {
  const [show, setShow] = useState<Show>("open");
  const [open, setOpen] = useState<number | null>(null);
  return (
    <main>
      {open !== null && <p>{open} open</p>}
      <label>
        Show{" "}
        <select value={show} onChange={(event) => setShow(event.target.value as Show)}>
          <option value="open">Open</option>
          <option value="done">Done</option>
          <option value="all">All</option>
        </select>
      </label>
      <List key={show} show={show} onCount={setOpen} />
    </main>
  );
}

createRoot(document.querySelector("#app")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
