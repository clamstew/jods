import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

type Piece = { id: number; title: string; player: string; minutes: string };

const DAY = 24 * 60;

const concert = store({
  pieces: [] as Piece[],
  start: "19:00",
});

const form = store({ title: "", player: "", minutes: "" });

const ui = store({ message: "" });

let lastId = 0;

function clockToMinutes(value: string): number | null {
  const m = /^(\d{1,2}):(\d{2})/.exec(value);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

function minutesToClock(t: number): string {
  const x = ((t % DAY) + DAY) % DAY;
  return `${String(Math.floor(x / 60)).padStart(2, "0")}:${String(x % 60).padStart(2, "0")}`;
}

// An empty or wrong minutes field counts as 0 minutes.
function lengthOf(p: Piece): number {
  const n = Math.floor(Number(p.minutes));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function playerOf(p: Piece): string {
  return p.player.trim();
}

function indexOfId(id: number): number {
  return concert.pieces.findIndex(p => p.id === id);
}

class ConcertApp extends JodsElement {
  // Keyboard: the piece picked up with the space bar, and where it was.
  private picked: { id: number; from: number } | null = null;
  // Mouse: the piece whose handle is pressed.
  private dragged: { id: number; pointer: number } | null = null;
  private focusTitle = false;
  private focusHandle: number | null = null;

  onconnect() {
    document.addEventListener(
      "keydown",
      e => {
        if (e.key !== "Escape") return;
        if (this.dragged) {
          const piece = concert.pieces.find(p => p.id === this.dragged!.id);
          this.dragged = null;
          if (piece) {
            this.say(`Put ${piece.title} back at place ${indexOfId(piece.id) + 1} of ${concert.pieces.length}`);
          }
        } else if (this.picked) {
          this.putBack();
        }
      },
      { signal: this.signal },
    );
  }

  onrender() {
    if (this.focusTitle) {
      this.focusTitle = false;
      this.querySelector<HTMLInputElement>('input[aria-label="New title"]')?.focus();
    }
    if (this.focusHandle !== null) {
      const id = this.focusHandle;
      this.focusHandle = null;
      this.querySelector<HTMLButtonElement>(`button[data-handle="${id}"]`)?.focus();
    }
  }

  say(text: string) {
    ui.message = text;
  }

  addPiece() {
    const title = form.title.trim();
    const minutes = Math.floor(Number(form.minutes));
    if (!title || !Number.isFinite(minutes) || minutes < 1) return;
    lastId += 1;
    concert.pieces.push({ id: lastId, title, player: form.player.trim(), minutes: String(minutes) });
    form.title = "";
    form.player = "";
    form.minutes = "";
    this.focusTitle = true;
  }

  removePiece(id: number) {
    const i = indexOfId(id);
    if (i < 0) return;
    if (this.picked) {
      if (this.picked.id === id) this.picked = null;
      else if (i < this.picked.from) this.picked.from -= 1;
    }
    concert.pieces.splice(i, 1);
  }

  movePiece(from: number, to: number) {
    const [p] = concert.pieces.splice(from, 1);
    concert.pieces.splice(to, 0, p);
    this.focusHandle = p.id;
  }

  // Mouse: press the handle, release over another piece.
  onHandleDown(e: PointerEvent, p: Piece) {
    if (e.button !== 0) return;
    this.picked = null;
    try {
      (e.currentTarget as HTMLElement | null)?.setPointerCapture(e.pointerId);
    } catch {
      // Not an active pointer; the drag still works through pointerup on the handle.
    }
    this.dragged = { id: p.id, pointer: e.pointerId };
  }

  onHandleUp(e: PointerEvent, p: Piece) {
    if (!this.dragged || this.dragged.id !== p.id) return;
    this.dragged = null;
    const n = concert.pieces.length;
    const from = indexOfId(p.id);
    const over = document.elementFromPoint(e.clientX, e.clientY)?.closest("li[data-id]");
    const to = over ? indexOfId(Number(over.getAttribute("data-id"))) : -1;
    if (to < 0) {
      this.say(`Put ${p.title} back at place ${from + 1} of ${n}`);
      return;
    }
    if (to !== from) this.movePiece(from, to);
    this.say(`Dropped ${p.title} at place ${to + 1} of ${n}`);
  }

  onHandleCancel(p: Piece) {
    if (this.dragged && this.dragged.id === p.id) this.dragged = null;
  }

  // Keyboard: space picks up and drops, arrows move while picked up.
  onHandleKey(e: KeyboardEvent, p: Piece) {
    if (e.key === " " || e.code === "Space") {
      e.preventDefault();
      if (e.repeat) return;
      if (this.picked) {
        if (this.picked.id === p.id) {
          this.picked = null;
          this.say(`Dropped ${p.title} at place ${indexOfId(p.id) + 1} of ${concert.pieces.length}`);
        }
        return;
      }
      const i = indexOfId(p.id);
      this.picked = { id: p.id, from: i };
      this.say(`Picked up ${p.title}, place ${i + 1} of ${concert.pieces.length}`);
      return;
    }
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      if (!this.picked || this.picked.id !== p.id) return;
      e.preventDefault();
      const from = indexOfId(p.id);
      const to = Math.min(Math.max(from + (e.key === "ArrowUp" ? -1 : 1), 0), concert.pieces.length - 1);
      if (to !== from) {
        this.movePiece(from, to);
        this.say(`${p.title} is now at place ${to + 1} of ${concert.pieces.length}`);
      }
    }
  }

  putBack() {
    if (!this.picked) return;
    const { id, from } = this.picked;
    this.picked = null;
    const piece = concert.pieces.find(p => p.id === id);
    if (!piece) return;
    const now = indexOfId(id);
    const to = Math.min(Math.max(from, 0), concert.pieces.length - 1);
    if (now !== to) this.movePiece(now, to);
    this.say(`Put ${piece.title} back at place ${to + 1} of ${concert.pieces.length}`);
  }

  render() {
    const pieces = concert.pieces;
    const start = clockToMinutes(concert.start);
    let t = start ?? 0;
    const rows = pieces.map((p, i) => {
      const begin = start === null ? "--:--" : minutesToClock(t);
      t += lengthOf(p);
      const player = playerOf(p);
      const noBreak = i > 0 && player !== "" && player === playerOf(pieces[i - 1]);
      return { p, begin, noBreak };
    });
    const end = start === null ? "--:--" : minutesToClock(t);

    return html`
      <form @submit=${() => this.addPiece()}>
        <input aria-label="New title" placeholder="Title" .value=${form.title} @input=${(e: any) => (form.title = e.target.value)} />
        <input aria-label="New player" placeholder="Player" .value=${form.player} @input=${(e: any) => (form.player = e.target.value)} />
        <input aria-label="New minutes" type="number" placeholder="Minutes" .value=${form.minutes} @input=${(e: any) => (form.minutes = e.target.value)} />
        <button>Add</button>
      </form>
      <p role="status">${ui.message}</p>
      <div class="layout">
        <div>
          <ol aria-label="Order">
            ${rows.map(
              ({ p }) => html`<li key=${p.id} data-id=${p.id}>
                <button type="button" class="handle" data-handle=${p.id}
                  @pointerdown=${(e: PointerEvent) => this.onHandleDown(e, p)}
                  @pointerup=${(e: PointerEvent) => this.onHandleUp(e, p)}
                  @pointercancel=${() => this.onHandleCancel(p)}
                  @keydown=${(e: KeyboardEvent) => this.onHandleKey(e, p)}>Move</button>
                <input aria-label="Title" .value=${p.title} @input=${(e: any) => (p.title = e.target.value)} />
                <input aria-label="Player" .value=${p.player} @input=${(e: any) => (p.player = e.target.value)} />
                <input aria-label="Minutes" type="number" .value=${p.minutes} @input=${(e: any) => (p.minutes = e.target.value)} />
                <button type="button" @click=${() => this.removePiece(p.id)}>Remove</button>
              </li>`,
            )}
          </ol>
        </div>
        <div>
          <p>
            <span>Start</span>
            <input type="time" aria-label="Start of the concert" .value=${concert.start} @input=${(e: any) => (concert.start = e.target.value)} />
          </p>
          <table aria-label="Timetable">
            <thead>
              <tr><th>Start</th><th>Title</th><th>Player</th><th></th></tr>
            </thead>
            <tbody>
              ${rows.map(
                ({ p, begin, noBreak }) => html`<tr key=${p.id}>
                  <td>${begin}</td>
                  <td><input aria-label="Title" .value=${p.title} @input=${(e: any) => (p.title = e.target.value)} /></td>
                  <td>${p.player}</td>
                  <td>${noBreak ? "No break" : null}</td>
                </tr>`,
              )}
            </tbody>
          </table>
          <p>End: ${end}</p>
        </div>
      </div>
    `;
  }
}

ConcertApp.define("concert-app");
document.querySelector("#app")!.append(document.createElement("concert-app"));
