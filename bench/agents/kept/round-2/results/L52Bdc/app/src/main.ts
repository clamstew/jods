import { store } from "jods";
import { history } from "jods/history";

type Point = { x: number; y: number };
type Style = { color: string; width: number };
type Tool = "pen" | "line" | "rect";
type Item =
  | ({ kind: "pen"; points: Point[] } & Style)
  | ({ kind: "line"; from: Point; to: Point } & Style)
  | ({ kind: "rect"; from: Point; to: Point } & Style);

const W = 600;
const H = 400;

// The drawn sketch. Every committed line, rectangle, dot or clear is one write, so one undo step.
const doc = store({ items: [] as Item[] });
const steps = history(doc, { maxEntries: 1e9 });

document.querySelector<HTMLDivElement>("#app")!.innerHTML = `
  <h1>Sketch pad</h1>
  <div class="bar">
    <fieldset>
      <legend>Tool</legend>
      <label><input type="radio" name="tool" value="pen" checked autocomplete="off"> Pen</label>
      <label><input type="radio" name="tool" value="line" autocomplete="off"> Line</label>
      <label><input type="radio" name="tool" value="rect" autocomplete="off"> Rectangle</label>
    </fieldset>
    <fieldset>
      <legend>Color</legend>
      <label><input type="radio" name="color" value="#000000" checked autocomplete="off"> Black</label>
      <label><input type="radio" name="color" value="#ff0000" autocomplete="off"> Red</label>
      <label><input type="radio" name="color" value="#0000ff" autocomplete="off"> Blue</label>
    </fieldset>
    <fieldset>
      <legend>Width</legend>
      <label><input type="radio" name="width" value="2" checked autocomplete="off"> Thin</label>
      <label><input type="radio" name="width" value="12" autocomplete="off"> Thick</label>
    </fieldset>
  </div>
  <div class="bar">
    <button type="button" id="undo">Undo</button>
    <button type="button" id="redo">Redo</button>
    <button type="button" id="clear">Clear</button>
    <button type="button" id="play">Play</button>
    <button type="button" id="download">Download</button>
  </div>
  <canvas id="sketch" role="img" aria-label="Sketch" width="${W}" height="${H}"></canvas>
`;

const canvas = document.querySelector<HTMLCanvasElement>("#sketch")!;
const ctx = canvas.getContext("2d")!;
const undoBtn = document.querySelector<HTMLButtonElement>("#undo")!;
const redoBtn = document.querySelector<HTMLButtonElement>("#redo")!;
const clearBtn = document.querySelector<HTMLButtonElement>("#clear")!;
const playBtn = document.querySelector<HTMLButtonElement>("#play")!;
const downloadBtn = document.querySelector<HTMLButtonElement>("#download")!;

// Current choices, read from the radios as they are shown (browsers may restore them on reload).
const checked = (name: string) =>
  document.querySelector<HTMLInputElement>(`input[name="${name}"]:checked`)?.value ?? "";
let tool = checked("tool") as Tool;
let color = checked("color");
let width = Number(checked("width"));

// The shape being drawn right now. It is not in the store until the button is released.
let drawing: { pointerId: number; item: Item } | null = null;

// Playback: the items of the sketch, and how many of them are shown so far.
let playing = false;
let playItems: Item[] = [];
let shown = 0;

function drawItem(c: CanvasRenderingContext2D, item: Item) {
  c.strokeStyle = item.color;
  c.fillStyle = item.color;
  c.lineWidth = item.width;
  c.lineCap = "round";
  c.lineJoin = "round";
  c.beginPath();
  if (item.kind === "pen") {
    const [first, ...rest] = item.points;
    if (!first) return;
    if (rest.length === 0) {
      // A click without moving: a dot.
      c.arc(first.x, first.y, item.width / 2, 0, Math.PI * 2);
      c.fill();
      return;
    }
    // Each sample is joined to the one before it, so a fast mouse leaves no gaps.
    c.moveTo(first.x, first.y);
    for (const p of rest) c.lineTo(p.x, p.y);
    c.stroke();
  } else if (item.kind === "line") {
    c.moveTo(item.from.x, item.from.y);
    c.lineTo(item.to.x, item.to.y);
    c.stroke();
  } else {
    const x = Math.min(item.from.x, item.to.x);
    const y = Math.min(item.from.y, item.to.y);
    c.strokeRect(x, y, Math.abs(item.to.x - item.from.x), Math.abs(item.to.y - item.from.y));
  }
}

function paint(c: CanvasRenderingContext2D, items: readonly Item[]) {
  c.fillStyle = "#ffffff";
  c.fillRect(0, 0, W, H);
  for (const item of items) drawItem(c, item);
}

function render() {
  const items = playing ? playItems.slice(0, shown) : doc.items;
  paint(ctx, items);
  if (drawing && !playing) drawItem(ctx, drawing.item);
}

function update() {
  undoBtn.disabled = playing || !steps.canUndo;
  redoBtn.disabled = playing || !steps.canRedo;
  clearBtn.disabled = playing;
  playBtn.disabled = playing;
  downloadBtn.disabled = playing;
}

function toPaper(e: PointerEvent): Point {
  const r = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - r.left - canvas.clientLeft) * (canvas.width / canvas.clientWidth),
    y: (e.clientY - r.top - canvas.clientTop) * (canvas.height / canvas.clientHeight),
  };
}

function endDrawing(keep: boolean) {
  if (!drawing) return;
  const { pointerId, item } = drawing;
  drawing = null; // clear this first: committing writes to the store and redraws
  if (canvas.hasPointerCapture(pointerId)) canvas.releasePointerCapture(pointerId);
  if (keep) {
    // A line or rectangle with no size is not drawn.
    const empty = item.kind !== "pen" && item.from.x === item.to.x && item.from.y === item.to.y;
    if (!empty) doc.items = [...doc.items, item];
  }
  render();
  update();
}

function cancelDrawing() {
  endDrawing(false);
}

canvas.addEventListener("pointerdown", (e) => {
  if (playing || e.button !== 0) return;
  // A new press means an earlier release was missed: that drawing is over.
  if (drawing) endDrawing(true);
  const p = toPaper(e);
  const style: Style = { color, width };
  let item: Item;
  if (tool === "pen") item = { kind: "pen", points: [p], ...style };
  else if (tool === "line") item = { kind: "line", from: p, to: p, ...style };
  else item = { kind: "rect", from: p, to: p, ...style };
  drawing = { pointerId: e.pointerId, item };
  canvas.setPointerCapture(e.pointerId); // moves and the release go on outside the paper too
  render();
  update();
});

canvas.addEventListener("pointermove", (e) => {
  if (!drawing || e.pointerId !== drawing.pointerId) return;
  const p = toPaper(e);
  const it = drawing.item;
  if (it.kind === "pen") it.points.push(p);
  else it.to = p;
  render();
});

canvas.addEventListener("pointerup", (e) => {
  if (drawing && e.pointerId === drawing.pointerId) endDrawing(true);
});
canvas.addEventListener("pointercancel", (e) => {
  if (drawing && e.pointerId === drawing.pointerId) endDrawing(true);
});
canvas.addEventListener("lostpointercapture", (e) => {
  if (drawing && e.pointerId === drawing.pointerId) endDrawing(true);
});

function undo() {
  if (playing) return;
  cancelDrawing();
  if (!steps.canUndo) return;
  steps.undo();
  render();
  update();
}

function redo() {
  if (playing) return;
  cancelDrawing();
  if (!steps.canRedo) return;
  steps.redo();
  render();
  update();
}

function clear() {
  if (playing || doc.items.length === 0) return;
  cancelDrawing();
  doc.items = [];
}

function play() {
  if (playing || doc.items.length === 0) return;
  cancelDrawing();
  playItems = [...doc.items];
  shown = 0;
  playing = true;
  update();
  render();
  const next = () => {
    shown++;
    render();
    if (shown < playItems.length) {
      setTimeout(next, 1000);
    } else {
      playing = false;
      playItems = [];
      update();
      render();
    }
  };
  setTimeout(next, 1000);
}

function download() {
  if (playing) return;
  cancelDrawing();
  const out = document.createElement("canvas");
  out.width = W;
  out.height = H;
  paint(out.getContext("2d")!, doc.items);
  const a = document.createElement("a");
  a.href = out.toDataURL("image/png");
  a.download = "sketch.png";
  document.body.append(a);
  a.click();
  a.remove();
}

undoBtn.addEventListener("click", undo);
redoBtn.addEventListener("click", redo);
clearBtn.addEventListener("click", clear);
playBtn.addEventListener("click", play);
downloadBtn.addEventListener("click", download);

document.querySelectorAll<HTMLInputElement>('input[name="tool"]').forEach((r) =>
  r.addEventListener("change", () => {
    if (r.checked) tool = r.value as Tool;
  }),
);
document.querySelectorAll<HTMLInputElement>('input[name="color"]').forEach((r) =>
  r.addEventListener("change", () => {
    if (r.checked) color = r.value;
  }),
);
document.querySelectorAll<HTMLInputElement>('input[name="width"]').forEach((r) =>
  r.addEventListener("change", () => {
    if (r.checked) width = Number(r.value);
  }),
);

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    cancelDrawing();
    return;
  }
  if (!(e.ctrlKey || e.metaKey)) return;
  const key = e.key.toLowerCase();
  if (key === "z" && !e.shiftKey) {
    e.preventDefault();
    undo();
  } else if (key === "y" || (key === "z" && e.shiftKey)) {
    e.preventDefault();
    redo();
  }
});

// Whatever changes the sketch (a commit, undo, redo, clear) redraws and updates the buttons.
doc.subscribe(() => {
  render();
  update();
});

render();
update();
