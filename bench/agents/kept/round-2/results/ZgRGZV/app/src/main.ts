import { store } from "jods";
import { history } from "jods/history";

type Tool = "pen" | "line" | "rect";
type Point = { x: number; y: number };
type Stroke = { kind: "pen"; color: string; width: number; points: Point[] };
type Segment = { kind: "line" | "rect"; color: string; width: number; from: Point; to: Point };
type Shape = Stroke | Segment;

const W = 600;
const H = 400;

// The drawing. Every write to it is one undo step.
const doc = store({ shapes: [] as Shape[] });
const steps = history(doc, { maxEntries: 100000 });

// Choices and playback. Not in the history.
const ui = store({
  tool: "pen" as Tool,
  color: "#000000",
  width: 2,
  playing: false,
  shown: 0,
});

// ---- Page ----

const app = document.querySelector<HTMLDivElement>("#app")!;
app.innerHTML = `
  <h1>Sketch pad</h1>
  <div class="bar">
    <fieldset>
      <legend>Tool</legend>
      <label><input type="radio" name="tool" value="pen" /> Pen</label>
      <label><input type="radio" name="tool" value="line" /> Line</label>
      <label><input type="radio" name="tool" value="rect" /> Rectangle</label>
    </fieldset>
    <fieldset>
      <legend>Color</legend>
      <label><input type="radio" name="color" value="#000000" /> Black</label>
      <label><input type="radio" name="color" value="#ff0000" /> Red</label>
      <label><input type="radio" name="color" value="#0000ff" /> Blue</label>
    </fieldset>
    <fieldset>
      <legend>Width</legend>
      <label><input type="radio" name="width" value="2" /> Thin</label>
      <label><input type="radio" name="width" value="12" /> Thick</label>
    </fieldset>
  </div>
  <canvas role="img" aria-label="Sketch" width="${W}" height="${H}"></canvas>
  <div class="bar">
    <button id="undo" type="button">Undo</button>
    <button id="redo" type="button">Redo</button>
    <button id="clear" type="button">Clear</button>
    <button id="play" type="button">Play</button>
    <button id="download" type="button">Download</button>
  </div>
`;

const canvas = document.querySelector<HTMLCanvasElement>("canvas")!;
const ctx = canvas.getContext("2d")!;
const undoBtn = document.querySelector<HTMLButtonElement>("#undo")!;
const redoBtn = document.querySelector<HTMLButtonElement>("#redo")!;
const clearBtn = document.querySelector<HTMLButtonElement>("#clear")!;
const playBtn = document.querySelector<HTMLButtonElement>("#play")!;
const downloadBtn = document.querySelector<HTMLButtonElement>("#download")!;

const radios = (name: string) =>
  [...document.querySelectorAll<HTMLInputElement>(`input[name="${name}"]`)];

// ---- Drawing ----

// The stroke or shape being drawn with the mouse button down. Not on the paper yet.
let current: Shape | null = null;
let pointerId: number | null = null;

function paperPoint(e: PointerEvent): Point {
  const r = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - r.left) * canvas.width) / r.width,
    y: ((e.clientY - r.top) * canvas.height) / r.height,
  };
}

function addPoint(points: Point[], p: Point) {
  const last = points[points.length - 1];
  if (!last || last.x !== p.x || last.y !== p.y) points.push(p);
}

function drawShape(c: CanvasRenderingContext2D, s: Shape) {
  c.strokeStyle = s.color;
  c.fillStyle = s.color;
  c.lineWidth = s.width;
  c.lineCap = "round";
  c.lineJoin = "round";
  if (s.kind === "pen") {
    if (s.points.length === 1) {
      // A click without a move: a dot
      const p = s.points[0];
      c.beginPath();
      c.arc(p.x, p.y, s.width / 2, 0, Math.PI * 2);
      c.fill();
      return;
    }
    c.beginPath();
    c.moveTo(s.points[0].x, s.points[0].y);
    for (let i = 1; i < s.points.length; i++) c.lineTo(s.points[i].x, s.points[i].y);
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

function paint(c: CanvasRenderingContext2D, shapes: readonly Shape[]) {
  c.fillStyle = "#ffffff";
  c.fillRect(0, 0, W, H);
  for (const s of shapes) drawShape(c, s);
}

function redraw() {
  const shapes = ui.playing ? doc.shapes.slice(0, ui.shown) : doc.shapes;
  paint(ctx, shapes);
  if (current) drawShape(ctx, current);
}

function refresh() {
  redraw();
  undoBtn.disabled = ui.playing || !steps.canUndo;
  redoBtn.disabled = ui.playing || !steps.canRedo;
  clearBtn.disabled = ui.playing;
  playBtn.disabled = ui.playing;
  downloadBtn.disabled = ui.playing;
  for (const r of radios("tool")) r.checked = r.value === ui.tool;
  for (const r of radios("color")) r.checked = r.value === ui.color;
  for (const r of radios("width")) r.checked = r.value === String(ui.width);
}

canvas.addEventListener("pointerdown", (e) => {
  if (e.button !== 0 || ui.playing || current) return;
  e.preventDefault();
  canvas.setPointerCapture(e.pointerId); // keeps moves and the release even outside the paper
  pointerId = e.pointerId;
  const p = paperPoint(e);
  const tool = ui.tool;
  if (tool === "pen") {
    current = { kind: "pen", color: ui.color, width: ui.width, points: [p] };
  } else {
    current = { kind: tool, color: ui.color, width: ui.width, from: p, to: p };
  }
  redraw();
});

canvas.addEventListener("pointermove", (e) => {
  const cur = current;
  if (!cur || e.pointerId !== pointerId) return;
  const coalesced = typeof e.getCoalescedEvents === "function" ? e.getCoalescedEvents() : [];
  const events = coalesced.length > 0 ? coalesced : [e];
  for (const ev of events) {
    const p = paperPoint(ev);
    if (cur.kind === "pen") addPoint(cur.points, p);
    else cur.to = p;
  }
  redraw();
});

function endStroke(e: PointerEvent, withLastPoint: boolean) {
  const cur = current;
  if (!cur || e.pointerId !== pointerId) return;
  if (withLastPoint) {
    const p = paperPoint(e);
    if (cur.kind === "pen") addPoint(cur.points, p);
    else cur.to = p;
  }
  current = null;
  pointerId = null;
  // A line or rectangle without any size is not drawn. A pen click stays as a dot.
  const empty = cur.kind !== "pen" && cur.from.x === cur.to.x && cur.from.y === cur.to.y;
  if (!empty) doc.shapes = [...doc.shapes, cur]; // one write, one undo step
  redraw();
}

canvas.addEventListener("pointerup", (e) => endStroke(e, true));
canvas.addEventListener("pointercancel", (e) => endStroke(e, false));

// ---- Actions ----

function undo() {
  if (ui.playing) return;
  steps.undo();
  refresh();
}

function redo() {
  if (ui.playing) return;
  steps.redo();
  refresh();
}

function clear() {
  if (ui.playing || doc.shapes.length === 0) return;
  doc.shapes = []; // one write, so one undo step
  refresh();
}

function play() {
  if (ui.playing) return;
  current = null;
  pointerId = null;
  const total = doc.shapes.length;
  if (total === 0) return;
  ui.shown = 0;
  ui.playing = true;
  let n = 0;
  const timer = setInterval(() => {
    n++;
    ui.shown = n;
    if (n >= total) {
      clearInterval(timer);
      ui.playing = false;
    }
  }, 1000);
}

function download() {
  if (ui.playing) return;
  // A separate canvas: only what is on the paper, on white, at 600 by 400
  const off = document.createElement("canvas");
  off.width = W;
  off.height = H;
  paint(off.getContext("2d")!, doc.shapes);
  off.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "sketch.png";
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, "image/png");
}

undoBtn.addEventListener("click", undo);
redoBtn.addEventListener("click", redo);
clearBtn.addEventListener("click", clear);
playBtn.addEventListener("click", play);
downloadBtn.addEventListener("click", download);

for (const r of radios("tool")) {
  r.addEventListener("change", () => (ui.tool = r.value as Tool));
}
for (const r of radios("color")) {
  r.addEventListener("change", () => (ui.color = r.value));
}
for (const r of radios("width")) {
  r.addEventListener("change", () => (ui.width = Number(r.value)));
}

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (current) {
      current = null;
      pointerId = null;
      redraw();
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

doc.subscribe(() => refresh());
ui.subscribe(() => refresh());
refresh();
