import { store } from "jods";
import { history } from "jods/history";

// ---- Types -----------------------------------------------------------------

type Pt = { x: number; y: number };
type Style = { color: string; width: number };
type Tool = "pen" | "line" | "rectangle";

type Shape =
  | ({ kind: "pen"; points: Pt[] } & Style)
  | ({ kind: "line"; from: Pt; to: Pt } & Style)
  | ({ kind: "rectangle"; from: Pt; to: Pt } & Style);

const W = 600;
const H = 400;

// ---- Markup ----------------------------------------------------------------

document.querySelector<HTMLDivElement>("#app")!.innerHTML = `
  <h1>Sketch pad</h1>
  <div class="controls">
    <fieldset>
      <legend>Tool</legend>
      <label><input type="radio" name="tool" value="pen" checked /> Pen</label>
      <label><input type="radio" name="tool" value="line" /> Line</label>
      <label><input type="radio" name="tool" value="rectangle" /> Rectangle</label>
    </fieldset>
    <fieldset>
      <legend>Color</legend>
      <label><input type="radio" name="color" value="#000000" checked /> Black</label>
      <label><input type="radio" name="color" value="#ff0000" /> Red</label>
      <label><input type="radio" name="color" value="#0000ff" /> Blue</label>
    </fieldset>
    <fieldset>
      <legend>Width</legend>
      <label><input type="radio" name="width" value="2" checked /> Thin</label>
      <label><input type="radio" name="width" value="12" /> Thick</label>
    </fieldset>
  </div>
  <div class="buttons">
    <button type="button" id="undo">Undo</button>
    <button type="button" id="redo">Redo</button>
    <button type="button" id="clear">Clear</button>
    <button type="button" id="play">Play</button>
    <button type="button" id="download">Download</button>
  </div>
  <canvas id="paper" role="img" aria-label="Sketch" width="${W}" height="${H}"></canvas>
`;

const canvas = document.querySelector<HTMLCanvasElement>("#paper")!;
const ctx = canvas.getContext("2d")!;
const undoBtn = document.querySelector<HTMLButtonElement>("#undo")!;
const redoBtn = document.querySelector<HTMLButtonElement>("#redo")!;
const clearBtn = document.querySelector<HTMLButtonElement>("#clear")!;
const playBtn = document.querySelector<HTMLButtonElement>("#play")!;
const downloadBtn = document.querySelector<HTMLButtonElement>("#download")!;

// ---- State -----------------------------------------------------------------

// The paper: committed shapes only. Undo/redo follow its writes.
const paper = store({ shapes: [] as Shape[] });
const paperHistory = history(paper, { maxEntries: 10000 });

// Choices and playback. Not in the history.
const ui = store({
  tool: "pen" as Tool,
  color: "#000000",
  width: 2,
  playing: false,
  shown: 0,
});

// Shape being drawn right now. Not in the store, so each mouse move is no undo step.
let drawing: Shape | null = null;
let drawingPointer: number | null = null;

// Shapes being replayed, and the timer that shows one more each second.
let playList: Shape[] = [];
let playTimer: number | undefined;

// ---- Painting --------------------------------------------------------------

function drawShape(c: CanvasRenderingContext2D, s: Shape): void {
  c.strokeStyle = s.color;
  c.fillStyle = s.color;
  c.lineWidth = s.width;
  if (s.kind === "pen") {
    const pts = s.points;
    if (pts.length === 1) {
      c.beginPath();
      c.arc(pts[0].x, pts[0].y, s.width / 2, 0, Math.PI * 2);
      c.fill();
      return;
    }
    c.beginPath();
    c.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) c.lineTo(pts[i].x, pts[i].y);
    c.stroke();
  } else if (s.kind === "line") {
    c.beginPath();
    c.moveTo(s.from.x, s.from.y);
    c.lineTo(s.to.x, s.to.y);
    c.stroke();
  } else {
    const x = Math.min(s.from.x, s.to.x);
    const y = Math.min(s.from.y, s.to.y);
    c.strokeRect(x, y, Math.abs(s.to.x - s.from.x), Math.abs(s.to.y - s.from.y));
  }
}

function paint(c: CanvasRenderingContext2D, shapes: readonly Shape[], extra: Shape | null): void {
  c.fillStyle = "#ffffff";
  c.fillRect(0, 0, W, H);
  c.lineCap = "round";
  c.lineJoin = "round";
  for (const s of shapes) drawShape(c, s);
  if (extra) drawShape(c, extra);
}

function update(): void {
  const playing = ui.playing;
  const shapes = playing ? playList.slice(0, ui.shown) : paper.shapes;
  paint(ctx, shapes, playing ? null : drawing);

  undoBtn.disabled = playing || !paperHistory.canUndo;
  redoBtn.disabled = playing || !paperHistory.canRedo;
  clearBtn.disabled = playing;
  playBtn.disabled = playing;
  downloadBtn.disabled = playing;
}

// ---- Drawing ---------------------------------------------------------------

// Position on the paper, also outside of it (the canvas clips what is off the paper).
function pos(e: PointerEvent): Pt {
  const r = canvas.getBoundingClientRect();
  const x = (e.clientX - r.left - canvas.clientLeft) * (canvas.width / canvas.clientWidth);
  const y = (e.clientY - r.top - canvas.clientTop) * (canvas.height / canvas.clientHeight);
  return { x, y };
}

function extend(p: Pt): void {
  if (!drawing) return;
  if (drawing.kind === "pen") {
    // A click without moving keeps a single point, which is drawn as a dot.
    const pts = drawing.points;
    const last = pts[pts.length - 1];
    if (last.x !== p.x || last.y !== p.y) pts.push(p);
  } else {
    drawing.to = p;
  }
}

function stopListening(): void {
  window.removeEventListener("pointermove", onMove);
  window.removeEventListener("pointerup", onUp);
  window.removeEventListener("pointercancel", onUp);
  drawingPointer = null;
}

function cancelDrawing(): void {
  drawing = null;
  stopListening();
}

// The drawing ends: keep what was drawn, if it has any size.
function commit(): void {
  const d = drawing;
  cancelDrawing();
  if (!d) return;
  if (d.kind !== "pen" && d.from.x === d.to.x && d.from.y === d.to.y) return;
  paper.shapes = [...paper.shapes, d];
}

function onMove(e: PointerEvent): void {
  if (!drawing || e.pointerId !== drawingPointer) return;
  extend(pos(e));
  if ((e.buttons & 1) === 0) {
    // Button released where no pointerup arrived (e.g. outside the window).
    commit();
  }
  update();
}

function onUp(e: PointerEvent): void {
  if (!drawing || e.pointerId !== drawingPointer) return;
  extend(pos(e));
  commit();
  update();
}

canvas.addEventListener("pointerdown", (e) => {
  if (e.button !== 0 || ui.playing || drawing) return;
  e.preventDefault();
  const p = pos(e);
  const style: Style = { color: ui.color, width: ui.width };
  if (ui.tool === "pen") {
    drawing = { kind: "pen", points: [p], ...style };
  } else if (ui.tool === "line") {
    drawing = { kind: "line", from: p, to: p, ...style };
  } else {
    drawing = { kind: "rectangle", from: p, to: p, ...style };
  }
  drawingPointer = e.pointerId;
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onUp);
  update();
});

// ---- Undo, redo, clear, play, download --------------------------------------

function undo(): void {
  if (ui.playing || !paperHistory.canUndo) return;
  cancelDrawing();
  paperHistory.undo();
  update();
}

function redo(): void {
  if (ui.playing || !paperHistory.canRedo) return;
  cancelDrawing();
  paperHistory.redo();
  update();
}

function clear(): void {
  if (ui.playing || paper.shapes.length === 0) return;
  cancelDrawing();
  paper.shapes = [];
  update();
}

function stopPlay(): void {
  window.clearInterval(playTimer);
  playTimer = undefined;
  playList = [];
  ui.shown = 0;
  ui.playing = false;
  update();
}

function playStep(): void {
  ui.shown = ui.shown + 1;
  if (ui.shown >= playList.length) {
    stopPlay();
  } else {
    update();
  }
}

function play(): void {
  if (ui.playing) return;
  cancelDrawing();
  playList = [...paper.shapes];
  ui.shown = 0;
  ui.playing = true;
  playTimer = window.setInterval(playStep, 1000);
  update();
}

function download(): void {
  if (ui.playing) return;
  const off = document.createElement("canvas");
  off.width = W;
  off.height = H;
  paint(off.getContext("2d")!, paper.shapes, null);
  const a = document.createElement("a");
  a.href = off.toDataURL("image/png");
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

// ---- Choices and keys -------------------------------------------------------

for (const radio of document.querySelectorAll<HTMLInputElement>('input[name="tool"]')) {
  radio.addEventListener("change", () => {
    ui.tool = radio.value as Tool;
  });
}
for (const radio of document.querySelectorAll<HTMLInputElement>('input[name="color"]')) {
  radio.addEventListener("change", () => {
    ui.color = radio.value;
  });
}
for (const radio of document.querySelectorAll<HTMLInputElement>('input[name="width"]')) {
  radio.addEventListener("change", () => {
    ui.width = Number(radio.value);
  });
}

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (drawing) {
      cancelDrawing();
      update();
    }
    return;
  }
  if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
  const key = e.key.toLowerCase();
  if (key === "z") {
    e.preventDefault();
    undo();
  } else if (key === "y") {
    e.preventDefault();
    redo();
  }
});

update();
