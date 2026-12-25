type Piece = { id: number; title: string; player: string; minutes: number };

document.querySelector("#app")!.innerHTML = `
  <h1>School concert</h1>
  <form>
    <label>New title <input id="new-title" /></label>
    <label>New player <input id="new-player" /></label>
    <label>New minutes <input id="new-minutes" type="number" /></label>
    <button>Add</button>
  </form>
  <p id="said" role="status"></p>
  <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem">
    <ol id="order" aria-label="Order"></ol>
    <section>
      <label>Start of the concert <input id="start" type="time" value="19:00" /></label>
      <table>
        <caption>Timetable</caption>
        <thead><tr><th>Time</th><th>Title</th><th>Player</th><th></th></tr></thead>
        <tbody id="timetable"></tbody>
      </table>
      <p id="end"></p>
    </section>
  </div>`;

const at = <T extends HTMLElement = HTMLInputElement>(id: string) => document.getElementById(id) as T;
const start = at("start");

let pieces: Piece[] = [];
let nextId = 1;
const views = new Map<number, View>();
type View = ReturnType<typeof makeView>;

const say = (text: string) => (at("said").textContent = text);
const indexOf = (piece: Piece) => pieces.indexOf(piece);
const placeOf = (piece: Piece) => `place ${indexOf(piece) + 1} of ${pieces.length}`;

function move(piece: Piece, to: number) {
  if (to < 0 || to >= pieces.length) return false;
  pieces.splice(indexOf(piece), 1);
  pieces.splice(to, 0, piece);
  draw();
  return true;
}

/** The piece that the mouse or the keyboard is moving. */
let dragged: Piece | null = null;
let picked: { piece: Piece; from: number } | null = null;

/** The elements of one piece on both sides. They live as long as the piece. */
function makeView(piece: Piece) {
  const item = document.createElement("li");
  item.innerHTML = `
    <button draggable="true" aria-label="Move">⠿</button>
    <input aria-label="Title" /> <input aria-label="Player" size="8" />
    <input aria-label="Minutes" type="number" style="width: 4rem" />
    <button>Remove</button>`;
  const [handle, remove] = item.querySelectorAll("button");
  const [title, player, minutes] = item.querySelectorAll("input");
  title.value = piece.title;
  player.value = piece.player;
  minutes.value = String(piece.minutes);

  const row = document.createElement("tr");
  row.innerHTML = `<td></td><td><input aria-label="Title" /></td><td></td><td></td>`;
  const [time, titleCell, who, warning] = row.cells;
  const otherTitle = titleCell.querySelector("input")!;

  title.addEventListener("input", () => change({ title: title.value }));
  otherTitle.addEventListener("input", () => change({ title: otherTitle.value }));
  player.addEventListener("input", () => change({ player: player.value }));
  minutes.addEventListener("input", () => change({ minutes: Number(minutes.value) || 0 }));
  function change(values: Partial<Piece>) {
    Object.assign(piece, values);
    draw();
  }
  remove.addEventListener("click", () => {
    pieces = pieces.filter((other) => other !== piece);
    draw();
  });

  handle.addEventListener("dragstart", (event) => {
    dragged = piece;
    event.dataTransfer!.effectAllowed = "move";
    event.dataTransfer!.setData("text/plain", piece.title);
  });
  handle.addEventListener("dragend", () => (dragged = null));
  item.addEventListener("dragover", (event) => dragged && event.preventDefault());
  item.addEventListener("drop", (event) => {
    event.preventDefault();
    if (dragged) move(dragged, indexOf(piece));
  });

  handle.addEventListener("click", (event) => event.preventDefault());
  handle.addEventListener("blur", () => {
    if (picked?.piece === piece && item.isConnected && !moving) picked = null;
  });
  handle.addEventListener("keydown", (event) => {
    if (event.key === " ") {
      event.preventDefault();
      say(picked ? `Dropped ${piece.title} at ${placeOf(piece)}` : `Picked up ${piece.title}, ${placeOf(piece)}`);
      picked = picked ? null : { piece, from: indexOf(piece) };
    } else if (picked && event.key === "Escape") {
      moveAndFocus(picked.from);
      say(`Put ${piece.title} back at ${placeOf(piece)}`);
      picked = null;
    } else if (picked && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
      event.preventDefault();
      if (moveAndFocus(indexOf(piece) + (event.key === "ArrowUp" ? -1 : 1))) {
        say(`${piece.title} is now at ${placeOf(piece)}`);
      }
    }
  });
  let moving = false;
  function moveAndFocus(to: number) {
    moving = true;
    const moved = move(piece, to);
    handle.focus(); // an element that moves in the page loses it
    moving = false;
    return moved;
  }

  return { item, row, title, otherTitle, time, who, warning };
}

const clock = (minutes: number) =>
  [Math.floor(minutes / 60) % 24, minutes % 60].map((n) => String(n).padStart(2, "0")).join(":");

/** Puts these elements into the parent, and touches only what is not in its place. */
function place(parent: HTMLElement, children: HTMLElement[]) {
  children.forEach((child, i) => {
    if (parent.children[i] !== child) parent.insertBefore(child, parent.children[i] ?? null);
  });
  while (parent.children.length > children.length) parent.lastElementChild!.remove();
}

function draw() {
  const [hours, minutes] = (start.value || "00:00").split(":").map(Number);
  let time = hours * 60 + minutes;
  const shown = pieces.map((piece, i) => {
    let view = views.get(piece.id);
    if (!view) views.set(piece.id, (view = makeView(piece)));
    for (const field of [view.title, view.otherTitle]) if (field.value !== piece.title) field.value = piece.title;
    view.time.textContent = clock(time);
    view.who.textContent = piece.player;
    const player = piece.player.trim();
    view.warning.textContent = player && pieces[i - 1]?.player.trim() === player ? "No break" : "";
    time += piece.minutes;
    return view;
  });
  place(at("order"), shown.map(({ item }) => item));
  place(at("timetable"), shown.map(({ row }) => row));
  at("end").textContent = `End: ${clock(time)}`;
}

document.querySelector("form")!.addEventListener("submit", (event) => {
  event.preventDefault();
  const [title, player, minutes] = [at("new-title"), at("new-player"), at("new-minutes")];
  if (!title.value.trim() || !(Number(minutes.value) >= 1)) return;
  pieces.push({ id: nextId++, title: title.value.trim(), player: player.value.trim(), minutes: Number(minutes.value) });
  for (const field of [title, player, minutes]) field.value = "";
  title.focus();
  draw();
});
start.addEventListener("input", draw);
draw();
