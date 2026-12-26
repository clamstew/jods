import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

type Piece = { id: number; title: string; player: string; minutes: string };

// The concert itself. Both sides of the page read from here, so they always agree.
const concert = store({
  start: "19:00",
  pieces: [] as Piece[],
  status: "",
});

// What is typed into the add form. Not shown anywhere else.
const form = store({ title: "", player: "", minutes: "" });

let nextId = 1;
// A piece picked up with the keyboard, and the place it had then (index).
let picked: { id: number; from: number } | null = null;
// A piece being dragged with the mouse.
let drag: { id: number } | null = null;

function minutesOf(p: Piece): number {
  const n = Number(p.minutes);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function clock(total: number): string {
  const t = ((Math.round(total) % 1440) + 1440) % 1440;
  return `${pad(Math.floor(t / 60))}:${pad(t % 60)}`;
}

function startMinutes(): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(concert.start);
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

function indexOf(id: number): number {
  return concert.pieces.findIndex(p => p.id === id);
}

function say(text: string) {
  concert.status = text;
}

// Moves the piece to index `to` of the list, as it is before the move.
// Dropped on the place of another piece, it takes that place.
function moveTo(id: number, to: number) {
  const from = indexOf(id);
  if (from < 0 || from === to) return;
  const [p] = concert.pieces.splice(from, 1);
  concert.pieces.splice(to, 0, p);
}

function newTitleField(): HTMLInputElement | null {
  return document.querySelector<HTMLInputElement>('input[aria-label="New title"]');
}

function addPiece() {
  const title = form.title.trim();
  const minutes = Number(form.minutes);
  if (!title || !(minutes >= 1)) return;
  concert.pieces.push({
    id: nextId++,
    title,
    player: form.player.trim(),
    minutes: String(minutes),
  });
  form.title = "";
  form.player = "";
  form.minutes = "";
  newTitleField()?.focus();
}

function removePiece(id: number) {
  if (picked?.id === id) picked = null;
  if (drag?.id === id) endDrag();
  concert.pieces = concert.pieces.filter(p => p.id !== id);
}

// Keyboard: space picks up and drops, arrows move while picked.
function pickUp(id: number) {
  const from = indexOf(id);
  if (from < 0) return;
  picked = { id, from };
  say(`Picked up ${concert.pieces[from].title}, place ${from + 1} of ${concert.pieces.length}`);
}

function step(delta: number) {
  if (!picked) return;
  const from = indexOf(picked.id);
  const to = from + delta;
  if (from < 0 || to < 0 || to >= concert.pieces.length) return;
  moveTo(picked.id, to);
  say(`${concert.pieces[to].title} is now at place ${to + 1} of ${concert.pieces.length}`);
}

function drop() {
  if (!picked) return;
  const i = indexOf(picked.id);
  picked = null;
  if (i < 0) return;
  say(`Dropped ${concert.pieces[i].title} at place ${i + 1} of ${concert.pieces.length}`);
}

function putBack() {
  if (!picked) return;
  const { id, from } = picked;
  picked = null;
  moveTo(id, from);
  const i = indexOf(id);
  if (i < 0) return;
  say(`Put ${concert.pieces[i].title} back at place ${i + 1} of ${concert.pieces.length}`);
}

function onHandleKey(e: any, id: number) {
  if (e.key === " ") {
    e.preventDefault();
    if (e.repeat) return;
    if (picked) drop();
    else pickUp(id);
  } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
    if (!picked) return;
    e.preventDefault();
    step(e.key === "ArrowUp" ? -1 : 1);
  }
}

// Mouse: press on the handle, release over another piece.
function startDrag(e: any, id: number) {
  if (e.button !== 0) return;
  drag = { id };
  window.addEventListener("pointerup", finishDrag);
  window.addEventListener("pointercancel", endDrag);
}

function endDrag() {
  drag = null;
  window.removeEventListener("pointerup", finishDrag);
  window.removeEventListener("pointercancel", endDrag);
}

function finishDrag(e: PointerEvent) {
  const d = drag;
  endDrag();
  if (!d) return;
  const target = document.elementFromPoint(e.clientX, e.clientY);
  const li = target?.closest<HTMLElement>("li[data-id]");
  if (!li) return;
  const to = indexOf(Number(li.dataset.id));
  if (to < 0) return;
  moveTo(d.id, to);
  const i = indexOf(d.id);
  if (i < 0) return;
  say(`Dropped ${concert.pieces[i].title} at place ${i + 1} of ${concert.pieces.length}`);
}

// Escape ends a keyboard pick-up (back to where it was) or a mouse drag (nothing moved).
window.addEventListener("keydown", e => {
  if (e.key !== "Escape") return;
  if (picked) {
    putBack();
  } else if (drag) {
    const d = drag;
    endDrag();
    const i = indexOf(d.id);
    if (i >= 0) say(`Put ${concert.pieces[i].title} back at place ${i + 1} of ${concert.pieces.length}`);
  }
});

class ConcertApp extends JodsElement {
  // Keeps the keyboard focus on the handle of the picked piece, after a move re-orders the rows.
  onrender() {
    if (!picked) return;
    const active = document.activeElement;
    if (active && active !== document.body) return;
    this.querySelector<HTMLElement>(`[data-handle="${picked.id}"]`)?.focus();
  }

  render() {
    const start = startMinutes();
    let elapsed = 0;

    const items = concert.pieces.map(
      p => html`<li key=${p.id} data-id=${String(p.id)}>
        <button type="button" aria-label="Move" data-handle=${String(p.id)}
          @pointerdown=${(e: any) => startDrag(e, p.id)}
          @keydown=${(e: any) => onHandleKey(e, p.id)}>Move</button>
        <input aria-label="Title" .value=${p.title} @input=${(e: any) => (p.title = e.target.value)} />
        <input aria-label="Player" .value=${p.player} @input=${(e: any) => (p.player = e.target.value)} />
        <input type="number" min="0" step="1" aria-label="Minutes" .value=${p.minutes} @input=${(e: any) => (p.minutes = e.target.value)} />
        <button type="button" @click=${() => removePiece(p.id)}>Remove</button>
      </li>`
    );

    const rows = concert.pieces.map((p, i) => {
      const begins = start === null ? "--:--" : clock(start + elapsed);
      const prev = concert.pieces[i - 1];
      const player = p.player.trim();
      const noBreak = i > 0 && player !== "" && prev.player.trim() === player;
      elapsed += minutesOf(p);
      return html`<tr key=${p.id}>
        <td>${begins}</td>
        <td><input aria-label="Title" .value=${p.title} @input=${(e: any) => (p.title = e.target.value)} /></td>
        <td>${p.player}</td>
        <td>${noBreak ? "No break" : null}</td>
      </tr>`;
    });

    const end = start === null ? "--:--" : clock(start + elapsed);

    return html`
      <h1>School concert</h1>
      <div class="layout">
        <section>
          <form novalidate @submit=${(e: any) => { e.preventDefault(); addPiece(); }}>
            <input aria-label="New title" .value=${form.title} @input=${(e: any) => (form.title = e.target.value)} />
            <input aria-label="New player" .value=${form.player} @input=${(e: any) => (form.player = e.target.value)} />
            <input type="number" step="any" aria-label="New minutes" .value=${form.minutes} @input=${(e: any) => (form.minutes = e.target.value)} />
            <button type="submit">Add</button>
          </form>
          <ol aria-label="Order">${items}</ol>
        </section>
        <section>
          <p>
            <input type="time" aria-label="Start of the concert" .value=${concert.start} @input=${(e: any) => (concert.start = e.target.value)} />
          </p>
          <table aria-label="Timetable">
            <thead><tr><th>Begins</th><th>Title</th><th>Player</th><th></th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
          <p>${`End: ${end}`}</p>
        </section>
      </div>
      <p role="status">${concert.status}</p>
    `;
  }
}
ConcertApp.define("concert-app");

document.querySelector("#app")!.append(document.createElement("concert-app"));
