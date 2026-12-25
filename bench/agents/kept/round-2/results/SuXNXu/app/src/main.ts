import { store } from "jods";
import { history } from "jods/history";

type Tool = "pen" | "line" | "rect";
type Point = { x: number; y: number };
type Stroke = { tool: Tool; color: string; width: number; points: Point[] };

const PAPER_W = 600;
const PAPER_H = 400;

// ---- State -------------------------------------------------------------

// What is on the paper. Every write here is one undo step.
const doc = store({ strokes: [] as Stroke[] });
const steps = history(doc, { maxEntries: 100000 });

// Choices for what is drawn next.
let tool: Tool = "pen";
let color = "#000000";
let width = 2;

// The stroke being drawn right now. Not in the store, so that each mouse move is no step.
let drawing: Stroke | null = null;
let activePointer = -1;

// Play: shows the strokes one by one. Not in the store, so it is no step either.
let playing = false;
let playList: Stroke[] = [];
let shown = 0;
let playTimer: number | undefined;

// ---- Page --------------------------------------------------------------

const app = document.querySelector<HTMLDivElement>("#app")!;
app.innerHTML = `
  <h1>Sketch pad</h1>
  <div class="choices">
    <fieldset>
      <legend>Tool</legend>
      <label><input type="radio" name="tool" value="pen" checked /> Pen</label>
      <label><input type="radio" name="tool" value="line" /> Line</label>
      <label><input type="radio" name="tool" value="rect" /> Rectangle</label>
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
    <button id="undo" type="button">Undo</button>
    <button id="redo" type="button">Redo</button>
    <button id="clear" type="button">Clear</button>
    <button id="play" type="button">Play</button>
    <button id="download" type="button">Download</button>
  </div>
  <canvas id="paper" role="img" aria-label="Sketch" width="${PAPER_W}" height="${PAPER_H}"></canvas>
`;

const $ = <T extends HTMLElement>(sel: string) => app.querySelector<T>(sel)!;
const canvas = $<HTMLCanvasElement>("#paper");
const ctx = canvas.getContext("2d")!;
const undoBtn = $<HTMLButtonElement>("#undo");
const redoBtn = $<HTMLButtonElement>("#redo");
const clearBtn = $<HTMLButtonElement>("#clear");
const playBtn = $<HTMLButtonElement>("#play");
const downloadBtn = $<HTMLButtonElement>("#download");

// ---- Drawing -----------------------------------------------------------

function drawStroke(c: CanvasRenderingContext2D, s: Stroke) {
  c.strokeStyle = s.color;
  c.fillStyle = s.color;
  c.lineWidth = s.width;
  c.lineCap = "round";
  c.lineJoin = "round";
  const a = s.points[0];
  const b = s.points[s.points.length - 1];
  if (s.tool === "pen") {
    if (s.points.length === 1) {
      // A click without moving: a dot.
      c.beginPath();
      c.arc(a.x, a.y, s.width / 2, 0, Math.PI * 2);
      c.fill();
      return;
    }
    c.beginPath();
    c.moveTo(a.x, a.y);
    for (let i = 1; i < s.points.length; i++) c.lineTo(s.points[i].x, s.points[i].y);
    c.stroke();
  } else if (s.tool === "line") {
    c.beginPath();
    c.moveTo(a.x, a.y);
    c.lineTo(b.x, b.y);
    c.stroke();
  } else {
    c.beginPath();
    c.strokeRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y));
  }
}

function paintOn(c: CanvasRenderingContext2D, list: readonly Stroke[], preview: Stroke | null) {
  c.fillStyle = "#ffffff";
  c.fillRect(0, 0, c.canvas.width, c.canvas.height);
  for (const s of list) drawStroke(c, s);
  if (preview) drawStroke(c, preview);
}

function currentList(): readonly Stroke[] {
  return playing ? playList.slice(0, shown) : doc.strokes;
}

// Paints the paper and sets which buttons are enabled.
function refresh() {
  paintOn(ctx, currentList(), playing ? null : drawing);
  const hasStrokes = doc.strokes.length > 0;
  undoBtn.disabled = playing || !steps.canUndo;
  redoBtn.disabled = playing || !steps.canRedo;
  clearBtn.disabled = playing || !hasStrokes;
  playBtn.disabled = playing || !hasStrokes;
  downloadBtn.disabled = playing;
}

// Mouse position in paper pixels. Can be outside the paper (negative or above 600/400).
function toPaper(e: PointerEvent | MouseEvent): Point {
  const r = canvas.getBoundingClientRect();
  const scaleX = canvas.width / canvas.clientWidth;
  const scaleY = canvas.height / canvas.clientHeight;
  return {
    x: (e.clientX - r.left - canvas.clientLeft) * scaleX,
    y: (e.clientY - r.top - canvas.clientTop) * scaleY,
  };
}

function addPenPoint(s: Stroke, p: Point) {
  const last = s.points[s.points.length - 1];
  if (p.x !== last.x || p.y !== last.y) s.points.push(p);
}

// Ends the stroke being drawn and keeps it, unless it is a line or rectangle with no size.
function finish() {
  const s = drawing;
  if (!s) return;
  drawing = null;
  activePointer = -1;
  const noSize =
    s.tool !== "pen" &&
    s.points[0].x === s.points[1].x &&
    s.points[0].y === s.points[1].y;
  if (!noSize) doc.strokes.push(s);
  refresh();
}

function cancelDrawing() {
  if (!drawing) return;
  drawing = null;
  activePointer = -1;
  refresh();
}

canvas.addEventListener("pointerdown", (e) => {
  if (playing || drawing || e.button !== 0) return;
  e.preventDefault();
  const p = toPaper(e);
  activePointer = e.pointerId;
  drawing = {
    tool,
    color,
    width,
    points: tool === "pen" ? [p] : [p, { ...p }],
  };
  refresh();
});

// Listening on the window: the stroke goes on when the mouse leaves the paper and comes back,
// and it ends when the button is released anywhere.
window.addEventListener("pointermove", (e) => {
  const s = drawing;
  if (!s || e.pointerId !== activePointer) return;
  if ((e.buttons & 1) === 0) {
    finish();
    return;
  }
  if (s.tool === "pen") {
    const samples = e.getCoalescedEvents();
    for (const ev of samples.length > 0 ? samples : [e]) addPenPoint(s, toPaper(ev));
  } else {
    s.points[1] = toPaper(e);
  }
  refresh();
});

window.addEventListener("pointerup", (e) => {
  if (e.pointerId === activePointer) finish();
});

window.addEventListener("pointercancel", (e) => {
  if (e.pointerId === activePointer) finish();
});

// ---- Choices -----------------------------------------------------------

function onChoice(name: string, apply: (value: string) => void) {
  app.querySelectorAll<HTMLInputElement>(`input[name="${name}"]`).forEach((input) => {
    input.addEventListener("change", () => {
      if (input.checked) apply(input.value);
    });
  });
}

onChoice("tool", (v) => (tool = v as Tool));
onChoice("color", (v) => (color = v));
onChoice("width", (v) => (width = Number(v)));

// ---- Buttons and keys --------------------------------------------------

function undo() {
  if (playing) return;
  steps.undo();
  refresh();
}

function redo() {
  if (playing) return;
  steps.redo();
  refresh();
}

function clear() {
  if (playing || doc.strokes.length === 0) return;
  doc.strokes = [];
  refresh();
}

function play() {
  if (playing || doc.strokes.length === 0) return;
  cancelDrawing();
  playList = doc.strokes.slice();
  shown = 0;
  playing = true;
  refresh();
  playTimer = window.setInterval(() => {
    shown++;
    if (shown >= playList.length) {
      window.clearInterval(playTimer);
      playTimer = undefined;
      playing = false;
      playList = [];
    }
    refresh();
  }, 1000);
}

function download() {
  if (playing) return;
  const out = document.createElement("canvas");
  out.width = PAPER_W;
  out.height = PAPER_H;
  paintOn(out.getContext("2d")!, doc.strokes, drawing);
  const link = document.createElement("a");
  link.href = out.toDataURL("image/png");
  link.download = "sketch.png";
  link.click();
}

undoBtn.addEventListener("click", undo);
redoBtn.addEventListener("click", redo);
clearBtn.addEventListener("click", clear);
playBtn.addEventListener("click", play);
downloadBtn.addEventListener("click", download);

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    cancelDrawing();
    return;
  }
  if (!(e.ctrlKey || e.metaKey) || e.shiftKey) return;
  const key = e.key.toLowerCase();
  if (key === "z") {
    e.preventDefault();
    undo();
  } else if (key === "y") {
    e.preventDefault();
    redo();
  }
});

// Redraw when the store changes (undo, redo, clear, and so on).
doc.subscribe(refresh);
refresh();
