import { store } from "jods";
import { batch } from "jods/batch";
import { history } from "jods/history";

type Tool = "pen" | "line" | "rect";
type ColorName = "black" | "red" | "blue";
type WidthName = "thin" | "thick";
interface Point {
  x: number;
  y: number;
}
// A pen stroke has many points (one point is a dot). A line or rectangle has two: start and end.
interface Shape {
  tool: Tool;
  color: string;
  width: number;
  points: Point[];
}

const W = 600;
const H = 400;
const COLORS: Record<ColorName, string> = { black: "#000000", red: "#ff0000", blue: "#0000ff" };
const WIDTHS: Record<WidthName, number> = { thin: 2, thick: 12 };

// What is on the paper. Each write to it (or each batch) is one undo step.
const doc = store({ shapes: [] as Shape[] });
const docHistory = history(doc, { maxEntries: 100000 });

// Choices and playback. These are not in the history.
const ui = store({
  tool: "pen" as Tool,
  color: "black" as ColorName,
  width: "thin" as WidthName,
  playing: false,
  playCount: 0,
});

document.querySelector<HTMLDivElement>("#app")!.innerHTML = `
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
      <label><input type="radio" name="color" value="black" /> Black</label>
      <label><input type="radio" name="color" value="red" /> Red</label>
      <label><input type="radio" name="color" value="blue" /> Blue</label>
    </fieldset>
    <fieldset>
      <legend>Width</legend>
      <label><input type="radio" name="width" value="thin" /> Thin</label>
      <label><input type="radio" name="width" value="thick" /> Thick</label>
    </fieldset>
  </div>
  <div class="bar">
    <button id="undo">Undo</button>
    <button id="redo">Redo</button>
    <button id="clear">Clear</button>
    <button id="play">Play</button>
    <button id="download">Download</button>
  </div>
  <canvas id="paper" role="img" aria-label="Sketch" width="600" height="400"></canvas>
`;

const $ = <T extends Element>(selector: string): T => document.querySelector<T>(selector)!;
const canvas = $<HTMLCanvasElement>("#paper");
const ctx = canvas.getContext("2d")!;
const undoBtn = $<HTMLButtonElement>("#undo");
const redoBtn = $<HTMLButtonElement>("#redo");
const clearBtn = $<HTMLButtonElement>("#clear");
const playBtn = $<HTMLButtonElement>("#play");
const downloadBtn = $<HTMLButtonElement>("#download");
const radios = document.querySelectorAll<HTMLInputElement>('input[type="radio"]');

// The stroke in progress. It is not in the store until the mouse is released.
let drawing: Shape | null = null;
let pointerId: number | null = null;
let playTimer = 0;

function drawShape(c: CanvasRenderingContext2D, s: Shape): void {
  c.strokeStyle = s.color;
  c.fillStyle = s.color;
  c.lineWidth = s.width;
  c.lineCap = "round";
  c.lineJoin = "round";
  const first = s.points[0];
  const last = s.points[s.points.length - 1];
  c.beginPath();
  if (s.tool === "rect") {
    c.strokeRect(first.x, first.y, last.x - first.x, last.y - first.y);
  } else if (s.points.length === 1) {
    c.arc(first.x, first.y, s.width / 2, 0, Math.PI * 2);
    c.fill();
  } else {
    c.moveTo(first.x, first.y);
    for (const p of s.points) c.lineTo(p.x, p.y);
    c.stroke();
  }
}

function paint(c: CanvasRenderingContext2D, shapes: Shape[]): void {
  c.fillStyle = "#ffffff";
  c.fillRect(0, 0, W, H);
  for (const s of shapes) drawShape(c, s);
}

function render(): void {
  const playing = ui.playing;
  const shown = playing ? doc.shapes.slice(0, ui.playCount) : doc.shapes.slice();
  paint(ctx, shown);
  if (drawing && !playing) drawShape(ctx, drawing);

  const choice: Record<string, string> = { tool: ui.tool, color: ui.color, width: ui.width };
  for (const input of radios) {
    input.checked = input.value === choice[input.name];
    input.disabled = playing;
  }
  undoBtn.disabled = playing || !docHistory.canUndo;
  redoBtn.disabled = playing || !docHistory.canRedo;
  clearBtn.disabled = playing;
  playBtn.disabled = playing;
  downloadBtn.disabled = playing;
}

function toPaper(e: PointerEvent): Point {
  const r = canvas.getBoundingClientRect();
  return { x: ((e.clientX - r.left) * W) / r.width, y: ((e.clientY - r.top) * H) / r.height };
}

function addPenPoint(s: Shape, p: Point): void {
  const last = s.points[s.points.length - 1];
  if (p.x !== last.x || p.y !== last.y) s.points.push(p);
}

function releaseCapture(): void {
  if (pointerId !== null && canvas.hasPointerCapture(pointerId)) {
    canvas.releasePointerCapture(pointerId);
  }
  pointerId = null;
}

// Gives up the stroke in progress. It is gone.
function cancelDrawing(): void {
  releaseCapture();
  drawing = null;
}

// Puts the stroke in progress on the paper as one step. A line or rectangle that did not move is dropped.
function commitDrawing(): void {
  const shape = drawing;
  cancelDrawing();
  if (!shape) return;
  if (shape.tool !== "pen") {
    const [a, b] = shape.points;
    if (a.x === b.x && a.y === b.y) return;
  }
  batch(doc, () => {
    doc.shapes.push(shape);
  });
}

canvas.addEventListener("pointerdown", (e) => {
  if (ui.playing || e.button !== 0) return;
  e.preventDefault();
  if (drawing) commitDrawing();
  const p = toPaper(e);
  drawing = {
    tool: ui.tool,
    color: COLORS[ui.color],
    width: WIDTHS[ui.width],
    points: ui.tool === "pen" ? [p] : [p, { ...p }],
  };
  pointerId = e.pointerId;
  // With capture, moves and the release keep coming when the mouse leaves the paper.
  canvas.setPointerCapture(e.pointerId);
  render();
});

canvas.addEventListener("pointermove", (e) => {
  if (!drawing || e.pointerId !== pointerId) return;
  if (e.buttons === 0) {
    // The button was released where we did not see it.
    commitDrawing();
    render();
    return;
  }
  if (drawing.tool === "pen") {
    for (const ev of [...e.getCoalescedEvents(), e]) addPenPoint(drawing, toPaper(ev));
  } else {
    drawing.points[1] = toPaper(e);
  }
  render();
});

canvas.addEventListener("pointerup", (e) => {
  if (!drawing || e.pointerId !== pointerId) return;
  if (drawing.tool === "pen") addPenPoint(drawing, toPaper(e));
  else drawing.points[1] = toPaper(e);
  commitDrawing();
  render();
});

canvas.addEventListener("pointercancel", (e) => {
  if (!drawing || e.pointerId !== pointerId) return;
  cancelDrawing();
  render();
});

function undo(): void {
  if (ui.playing || !docHistory.canUndo) return;
  cancelDrawing();
  docHistory.undo();
  render();
}

function redo(): void {
  if (ui.playing || !docHistory.canRedo) return;
  cancelDrawing();
  docHistory.redo();
  render();
}

function clearPaper(): void {
  if (ui.playing || doc.shapes.length === 0) return;
  cancelDrawing();
  batch(doc, () => {
    doc.shapes = [];
  });
  render();
}

// Shows the shapes one by one, one per second. Nothing on the paper changes.
function play(): void {
  const total = doc.shapes.length;
  if (ui.playing || total === 0) return;
  cancelDrawing();
  ui.playCount = 0;
  ui.playing = true;
  render();
  playTimer = window.setInterval(() => {
    ui.playCount += 1;
    if (ui.playCount >= total) {
      window.clearInterval(playTimer);
      ui.playing = false;
    }
    render();
  }, 1000);
}

function download(): void {
  const out = document.createElement("canvas");
  out.width = W;
  out.height = H;
  paint(out.getContext("2d")!, doc.shapes.slice());
  out.toBlob((blob) => {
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

for (const input of radios) {
  input.addEventListener("change", () => {
    if (input.name === "tool") ui.tool = input.value as Tool;
    else if (input.name === "color") ui.color = input.value as ColorName;
    else ui.width = input.value as WidthName;
    render();
  });
}

undoBtn.addEventListener("click", undo);
redoBtn.addEventListener("click", redo);
clearBtn.addEventListener("click", clearPaper);
playBtn.addEventListener("click", play);
downloadBtn.addEventListener("click", download);

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (drawing) {
      cancelDrawing();
      render();
    }
    return;
  }
  if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey) return;
  const key = e.key.toLowerCase();
  if (key === "z") {
    e.preventDefault();
    undo();
  } else if (key === "y") {
    e.preventDefault();
    redo();
  }
});

doc.subscribe(() => render());
ui.subscribe(() => render());
render();
