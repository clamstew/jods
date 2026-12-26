import { bind, html, mount, store } from "jods/web";

interface Piece {
  id: number;
  title: string;
  player: string;
  minutes: number | null;
}

const state = store({
  start: "19:00",
  pieces: [] as Piece[],
  status: "",
  dragId: null as number | null,
  dragOver: null as number | null,
  kbId: null as number | null,
  kbFrom: 0,
});

const form = store({
  title: "",
  player: "",
  minutes: null as number | null,
});

let nextId = 1;

// ---------- helpers ----------

function indexOfId(id: number | null): number {
  return state.pieces.findIndex((p) => p.id === id);
}

function nameOf(id: number): string {
  const p = state.pieces.find((x) => x.id === id);
  return p && p.title.trim() !== "" ? p.title : "piece";
}

// Moves the piece with `id` so that it ends at index `to`.
function moveTo(id: number, to: number) {
  const from = indexOfId(id);
  if (from < 0 || to < 0 || to >= state.pieces.length || from === to) return;
  const [item] = state.pieces.splice(from, 1);
  state.pieces.splice(to, 0, item);
}

function focusHandle(id: number) {
  requestAnimationFrame(() => {
    document
      .querySelector<HTMLButtonElement>(`li[data-id="${id}"] .move`)
      ?.focus();
  });
}

// ---------- form and list ----------

function add() {
  const title = form.title.trim();
  const minutes = form.minutes;
  if (!title || minutes === null || !(minutes >= 1)) return;
  state.pieces.push({
    id: nextId++,
    title,
    player: form.player.trim(),
    minutes,
  });
  form.title = "";
  form.player = "";
  form.minutes = null;
  document.getElementById("new-title")?.focus();
}

function remove(id: number) {
  const i = indexOfId(id);
  if (i < 0) return;
  if (state.kbId === id) state.kbId = null;
  if (state.dragId === id) {
    state.dragId = null;
    state.dragOver = null;
  }
  state.pieces.splice(i, 1);
}

// ---------- mouse drag (by the handle) ----------

function dragStart(e: PointerEvent, id: number) {
  if (e.button !== 0) return;
  (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  state.dragId = id;
  state.dragOver = null;
}

function dragMove(e: PointerEvent) {
  if (state.dragId === null) return;
  const li = document
    .elementFromPoint(e.clientX, e.clientY)
    ?.closest("li[data-id]");
  const over = li ? Number(li.getAttribute("data-id")) : null;
  const next = over === state.dragId ? null : over;
  if (next !== state.dragOver) state.dragOver = next;
}

function dragEnd(id: number) {
  if (state.dragId !== id) return;
  const over = state.dragOver;
  state.dragId = null;
  state.dragOver = null;
  if (over !== null) moveTo(id, indexOfId(over));
}

function dragCancel() {
  state.dragId = null;
  state.dragOver = null;
}

// ---------- keyboard move (by the handle) ----------

function pickUp(id: number) {
  const i = indexOfId(id);
  if (i < 0) return;
  state.kbId = id;
  state.kbFrom = i;
  state.status = `Picked up ${nameOf(id)}, place ${i + 1} of ${state.pieces.length}`;
}

function step(delta: number) {
  const id = state.kbId;
  if (id === null) return;
  const i = indexOfId(id);
  const j = i + delta;
  if (i < 0 || j < 0 || j >= state.pieces.length) return;
  moveTo(id, j);
  state.status = `${nameOf(id)} is now at place ${j + 1} of ${state.pieces.length}`;
}

function drop() {
  const id = state.kbId;
  if (id === null) return;
  state.kbId = null;
  const i = indexOfId(id);
  if (i < 0) return;
  state.status = `Dropped ${nameOf(id)} at place ${i + 1} of ${state.pieces.length}`;
}

function putBack() {
  const id = state.kbId;
  if (id === null) return;
  state.kbId = null;
  const n = state.pieces.length;
  if (indexOfId(id) < 0 || n === 0) return;
  const target = Math.min(Math.max(state.kbFrom, 0), n - 1);
  moveTo(id, target);
  state.status = `Put ${nameOf(id)} back at place ${target + 1} of ${n}`;
}

function onHandleKey(e: KeyboardEvent, id: number) {
  if (e.key === " " || e.key === "Spacebar") {
    e.preventDefault();
    if (e.repeat) return;
    if (state.kbId !== null) drop();
    else pickUp(id);
  } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
    if (state.kbId !== id) return;
    e.preventDefault();
    step(e.key === "ArrowUp" ? -1 : 1);
  } else {
    return;
  }
  focusHandle(id);
}

// Escape ends a mouse drag (nothing moved) or puts a picked-up piece back.
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (state.dragId !== null) {
    dragCancel();
  } else if (state.kbId !== null) {
    const id = state.kbId;
    putBack();
    focusHandle(id);
  }
});

// ---------- timetable ----------

function clock(total: number): string {
  const m = ((Math.floor(total + 1e-7) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

function toMinutes(t: string): number | null {
  const m = /^(\d{1,2}):(\d{2})/.exec(t);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

function minutesOf(p: Piece): number {
  return typeof p.minutes === "number" && p.minutes > 0 ? p.minutes : 0;
}

function hasPlayer(p: Piece): boolean {
  return p.player.trim() !== "";
}

function schedule() {
  const start = toMinutes(state.start);
  let t = start ?? 0;
  const rows = state.pieces.map((p, i) => {
    const begin = start === null ? "--:--" : clock(t);
    t += minutesOf(p);
    const prev = i > 0 ? state.pieces[i - 1] : null;
    const brk =
      prev !== null &&
      hasPlayer(p) &&
      hasPlayer(prev) &&
      p.player.trim() === prev.player.trim();
    return { p, begin, brk };
  });
  return { rows, end: start === null ? "--:--" : clock(t) };
}

// ---------- view ----------

const cls = (p: Piece) =>
  [
    state.dragId === p.id && "dragging",
    state.dragOver === p.id && "over",
    state.kbId === p.id && "picked",
  ]
    .filter(Boolean)
    .join(" ") || null;

const row = (p: Piece) => html`
  <li key=${p.id} data-id=${p.id} class=${cls(p)}>
    <button
      type="button"
      class="move"
      @pointerdown=${(e: PointerEvent) => dragStart(e, p.id)}
      @pointermove=${(e: PointerEvent) => dragMove(e)}
      @pointerup=${() => dragEnd(p.id)}
      @pointercancel=${() => dragCancel()}
      @keydown=${(e: KeyboardEvent) => onHandleKey(e, p.id)}
    >Move</button>
    <input aria-label="Title" value=${bind(p, "title")} />
    <input aria-label="Player" value=${bind(p, "player")} />
    <input aria-label="Minutes" type="number" step="any" value=${bind(p, "minutes")} />
    <button type="button" @click=${() => remove(p.id)}>Remove</button>
  </li>
`;

mount("#app", () => {
  const { rows, end } = schedule();
  return html`
    <h1>School concert</h1>
    <div class="layout">
      <section>
        <form @submit=${add}>
          <label for="new-title">New title</label>
          <input id="new-title" value=${bind(form, "title")} />
          <label for="new-player">New player</label>
          <input id="new-player" value=${bind(form, "player")} />
          <label for="new-minutes">New minutes</label>
          <input id="new-minutes" type="number" step="any" value=${bind(form, "minutes")} />
          <button>Add</button>
        </form>
        <ol aria-label="Order">${state.pieces.map(row)}</ol>
      </section>
      <section>
        <p>
          <label for="start">Start of the concert</label>
          <input id="start" type="time" value=${bind(state, "start")} />
        </p>
        <table aria-label="Timetable">
          <thead>
            <tr><th>Start</th><th>Title</th><th>Player</th><th></th></tr>
          </thead>
          <tbody>
            ${rows.map(
              (r) => html`<tr key=${r.p.id}>
                <td>${r.begin}</td>
                <td><input aria-label="Title" value=${bind(r.p, "title")} /></td>
                <td>${r.p.player}</td>
                <td>${r.brk ? "No break" : null}</td>
              </tr>`,
            )}
          </tbody>
        </table>
        <p>End: ${end}</p>
      </section>
    </div>
    <p role="status">${state.status}</p>
  `;
});
