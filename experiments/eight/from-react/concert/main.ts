import { computed, define, html, json, store } from "jods/web";

type Piece = { id: string; title: string; player: string; minutes: string };

const concert = store({
  pieces: [] as Piece[],
  start: "19:00",
  /** When each piece begins, in minutes after midnight. The last one is the end of the concert. */
  times: computed((): number[] => {
    const [hours, minutes] = (concert.start || "00:00").split(":").map(Number);
    const times = [hours * 60 + minutes];
    for (const piece of concert.pieces) times.push(times.at(-1)! + (Number(piece.minutes) || 0));
    return times;
  }),
  /** The keyboard has picked this piece up, and it was at this place. */
  picked: null as { id: string; from: number } | null,
  said: "",
  /** The mouse drags this piece. The list shows it at its new place already. */
  dragged: null as string | null,
});

const form = store({ title: "", player: "", minutes: "" });

function add(event: SubmitEvent) {
  event.preventDefault();
  const title = form.title.trim();
  if (!title || !(Number(form.minutes) >= 1)) return;
  concert.pieces.push({ id: crypto.randomUUID(), title, player: form.player, minutes: form.minutes });
  Object.assign(form, { title: "", player: "", minutes: "" });
  (event.target as HTMLFormElement).querySelector("input")!.focus();
}

function move(from: number, to: number) {
  const [piece] = concert.pieces.splice(from, 1);
  concert.pieces.splice(to, 0, piece);
}

function onHandleKey(event: KeyboardEvent, { id, title }: Piece, at: number) {
  const { pieces, picked } = concert;
  const place = (i: number) => `place ${i + 1} of ${pieces.length}`;
  if (event.key === " ") {
    event.preventDefault();
    concert.picked = picked ? null : { id, from: at };
    concert.said = picked ? `Dropped ${title} at ${place(at)}` : `Picked up ${title}, ${place(at)}`;
  } else if (picked && event.key === "Escape") {
    move(at, picked.from);
    concert.picked = null;
    concert.said = `Put ${title} back at ${place(picked.from)}`;
  } else if (picked && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
    event.preventDefault();
    const to = event.key === "ArrowUp" ? at - 1 : at + 1;
    if (!pieces[to]) return;
    move(at, to);
    concert.said = `${title} is now at ${place(to)}`;
  }
}

/** The pieces as they were when the mouse took one. Escape brings them back. */
let before: Piece[] = [];

function drag(id: string) {
  if (concert.dragged === id) return;
  before = json(concert).pieces;
  concert.dragged = id;
}

addEventListener("pointermove", ({ clientY }) => {
  const from = concert.pieces.findIndex((piece) => piece.id === concert.dragged);
  if (from < 0) return;
  const rows = [...document.querySelectorAll("ol > li")].map((row) => row.getBoundingClientRect());
  const to = rows.findIndex(({ top, bottom }) => clientY >= top && clientY < bottom);
  if (to >= 0 && to !== from) move(from, to);
});
addEventListener("pointerup", () => (concert.dragged = null));
addEventListener("keydown", ({ key }) => {
  if (key !== "Escape" || !concert.dragged) return;
  concert.pieces = before;
  concert.dragged = null;
});

function clock(minutes: number) {
  const two = (n: number) => String(n).padStart(2, "0");
  return `${two(Math.floor(minutes / 60) % 24)}:${two(minutes % 60)}`;
}

/** A field for `of[key]`. Minutes can be 2.5 too: without step="any" the browser would not send the form. */
const field = <K extends string>(label: string, of: Record<K, string>, key: K, type = "text") =>
  html`<label>${label} <input
    type=${type}
    step=${type === "number" && "any"}
    .value=${of[key]}
    @input=${(e) => (of[key] = e.target.value)}
  /></label>`;

// A line break between two buttons or labels would show as a gap, so here they are only inside of tags.
const orderRow = (piece: Piece, at: number) =>
  html`<li key=${piece.id} style="opacity: ${piece.id === concert.dragged ? 0.5 : 1}"><button
    style="touch-action: none"
    aria-pressed=${piece.id === concert.picked?.id}
    @pointerdown=${() => drag(piece.id)}
    @keydown=${(e) => onHandleKey(e, piece, at)}
  >Move</button>${field("Title", piece, "title")}${field("Player", piece, "player")}${field("Minutes", piece, "minutes", "number")}<button
    @click=${() => concert.pieces.splice(at, 1)}
  >Remove</button></li>`;

const timeRow = (piece: Piece, at: number) => {
  const player = piece.player.trim();
  const noBreak = player && player === concert.pieces[at - 1]?.player.trim();
  return html`<tr key=${piece.id}>
    <th>${clock(concert.times[at])}</th>
    <td><input aria-label="Title" .value=${piece.title} @input=${(e) => (piece.title = e.target.value)} /></td>
    <td>${piece.player}${noBreak && html`<em> No break</em>`}</td>
  </tr>`;
};

define("concert-app", () => html`<main>
  <form @submit=${add}>${field("New title", form, "title")}${field("New player", form, "player")}${field("New minutes", form, "minutes", "number")}<button>Add</button></form>
  <p role="status">${concert.said}</p>
  <div style="display: flex; gap: 2rem">
    <section>
      <h2 id="order">Order</h2>
      <ol aria-labelledby="order">${concert.pieces.map(orderRow)}</ol>
    </section>
    <section>
      <h2 id="timetable">Timetable</h2>
      ${field("Start of the concert", concert, "start", "time")}
      <table aria-labelledby="timetable">
        <tbody>${concert.pieces.map(timeRow)}</tbody>
      </table>
      <p>End: ${clock(concert.times.at(-1)!)}</p>
    </section>
  </div>
</main>`);

document.querySelector("#app")!.append(document.createElement("concert-app"));
