import { bind, html, mount, store } from "jods/web";

type Piece = { id: number; title: string; player: string; minutes: number | null };
type Mode = "mouse" | "key";
type Drag = { id: number; from: number; mode: Mode } | null;
type Row = { p: Piece; at: number | null; brk: boolean };

const state = store({
  pieces: [] as Piece[],
  start: "19:00",
  drag: null as Drag,
  message: "",
});

const form = store({ title: "", player: "", minutes: null as number | null });

let nextId = 1;

// ---------- helpers ----------

const indexOf = (id: number) => state.pieces.findIndex(p => p.id === id);
const count = () => state.pieces.length;
const place = (id: number) => indexOf(id) + 1;
const label = (id: number) => state.pieces[indexOf(id)]?.title.trim() || "Untitled piece";
const say = (text: string) => {
  state.message = text;
};

function moveTo(from: number, to: number) {
  if (from < 0 || to < 0 || to >= count() || from === to) return;
  const [piece] = state.pieces.splice(from, 1);
  state.pieces.splice(to, 0, piece);
}

function focusHandle(id: number) {
  document.querySelector<HTMLElement>(`[data-handle="${id}"]`)?.focus();
}

const lengthOf = (p: Piece) => Math.max(0, Math.round(p.minutes ?? 0));

function parseStart(text: string): number | null {
  const m = /^(\d{1,2}):(\d{2})/.exec(text);
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

const pad = (n: number) => String(n).padStart(2, "0");

function clock(t: number | null): string {
  if (t === null) return "--:--";
  const m = ((t % 1440) + 1440) % 1440;
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
}

function timetable(): { rows: Row[]; end: number | null } {
  const start = parseStart(state.start);
  let t = start ?? 0;
  const rows: Row[] = state.pieces.map((p, i) => {
    const player = p.player.trim();
    const brk = i > 0 && player !== "" && state.pieces[i - 1].player.trim() === player;
    const at = start === null ? null : t;
    t += lengthOf(p);
    return { p, at, brk };
  });
  return { rows, end: start === null ? null : t };
}

// ---------- moving ----------

function pickUp(id: number, mode: Mode) {
  const i = indexOf(id);
  if (i < 0 || state.drag) return;
  state.drag = { id, from: i, mode };
  say(`Picked up ${label(id)}, place ${i + 1} of ${count()}`);
}

function dropNow() {
  const d = state.drag;
  if (!d) return;
  state.drag = null;
  say(`Dropped ${label(d.id)} at place ${place(d.id)} of ${count()}`);
}

function putBack() {
  const d = state.drag;
  if (!d) return;
  const i = indexOf(d.id);
  if (i >= 0) moveTo(i, Math.min(d.from, count() - 1));
  state.drag = null;
  if (indexOf(d.id) >= 0) {
    say(`Put ${label(d.id)} back at place ${place(d.id)} of ${count()}`);
  }
}

function step(delta: number) {
  const d = state.drag;
  if (!d) return;
  const i = indexOf(d.id);
  const to = i + delta;
  if (i < 0 || to < 0 || to >= count()) return;
  moveTo(i, to);
  say(`${label(d.id)} is now at place ${place(d.id)} of ${count()}`);
}

function onPointerDown(e: PointerEvent, id: number) {
  if (e.button !== 0) return;
  putBack();
  pickUp(id, "mouse");
  (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
}

function onPointerUp(e: PointerEvent, id: number) {
  const d = state.drag;
  if (!d || d.mode !== "mouse" || d.id !== id) return;
  const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("li[data-piece]");
  const targetId = hit ? Number(hit.dataset.piece) : NaN;
  if (indexOf(targetId) < 0) {
    putBack();
    return;
  }
  moveTo(indexOf(id), indexOf(targetId));
  dropNow();
}

function onHandleKey(e: KeyboardEvent, id: number) {
  const d = state.drag;
  if (e.key === " " || e.key === "Spacebar") {
    e.preventDefault();
    if (e.repeat) return;
    if (!d) pickUp(id, "key");
    else if (d.id === id && d.mode === "key") dropNow();
    else return;
    focusHandle(id);
  } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
    if (!d || d.id !== id || d.mode !== "key") return;
    e.preventDefault();
    step(e.key === "ArrowUp" ? -1 : 1);
    focusHandle(id);
  }
}

// Escape ends any dragging and puts the piece back, from the keyboard or the mouse.
window.addEventListener("keydown", e => {
  const d = state.drag;
  if (e.key !== "Escape" || !d) return;
  e.preventDefault();
  putBack();
  if (d.mode === "key") focusHandle(d.id);
});

// ---------- editing ----------

function add() {
  const title = form.title.trim();
  const minutes = form.minutes;
  if (!title || minutes === null || !(minutes >= 1)) return;
  state.pieces.push({ id: nextId++, title, player: form.player.trim(), minutes });
  form.title = "";
  form.player = "";
  form.minutes = null;
  (document.getElementById("new-title") as HTMLInputElement | null)?.focus();
}

function remove(id: number) {
  if (state.drag?.id === id) state.drag = null;
  const i = indexOf(id);
  if (i >= 0) state.pieces.splice(i, 1);
}

// ---------- views ----------

const row = (p: Piece) => html`
  <li key=${p.id} data-piece=${String(p.id)} class=${state.drag?.id === p.id ? "picked" : null}>
    <button type="button" data-handle=${String(p.id)}
      @pointerdown=${(e: PointerEvent) => onPointerDown(e, p.id)}
      @pointerup=${(e: PointerEvent) => onPointerUp(e, p.id)}
      @pointercancel=${() => {
        const d = state.drag;
        if (d && d.mode === "mouse" && d.id === p.id) putBack();
      }}
      @keydown=${(e: KeyboardEvent) => onHandleKey(e, p.id)}>Move</button>
    <input aria-label="Title" value=${bind(p, "title")} />
    <input aria-label="Player" value=${bind(p, "player")} />
    <input aria-label="Minutes" type="number" min="0" value=${bind(p, "minutes")} />
    <button type="button" @click=${() => remove(p.id)}>Remove</button>
  </li>
`;

const timeRow = (r: Row) => html`
  <tr key=${r.p.id}>
    <td>${clock(r.at)}</td>
    <td><input aria-label="Title" value=${bind(r.p, "title")} /></td>
    <td>${r.p.player}</td>
    <td>${r.brk ? "No break" : null}</td>
  </tr>
`;

mount("#app", () => {
  const { rows, end } = timetable();
  return html`
    <h1>School concert</h1>
    <form novalidate @submit=${add}>
      <label for="new-title">New title</label>
      <input id="new-title" value=${bind(form, "title")} />
      <label for="new-player">New player</label>
      <input id="new-player" value=${bind(form, "player")} />
      <label for="new-minutes">New minutes</label>
      <input id="new-minutes" type="number" min="1" value=${bind(form, "minutes")} />
      <button>Add</button>
    </form>
    <div class="layout">
      <section>
        <h2>Order</h2>
        <ol aria-label="Order">${state.pieces.map(row)}</ol>
      </section>
      <section>
        <h2>Timetable</h2>
        <label for="start">Start of the concert</label>
        <input id="start" type="time" value=${bind(state, "start")} />
        <table aria-label="Timetable">
          <thead><tr><th>Time</th><th>Title</th><th>Player</th><th></th></tr></thead>
          <tbody>${rows.map(timeRow)}</tbody>
        </table>
        <p>End: ${clock(end)}</p>
      </section>
    </div>
    <p role="status">${state.message}</p>
  `;
});
