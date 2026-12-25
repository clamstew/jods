import { store } from "jods";
import { history } from "jods/history";

type Tool = "pen" | "line" | "rect";
type Point = { x: number; y: number };
type Shape = { tool: Tool; color: string; width: number; points: Point[] };

const W = 600;
const H = 400;

// Only finished shapes are in the store. Each write to it is one undo step.
const sketch = store({ shapes: [] as Shape[] });
const log = history(sketch, { maxEntries: 500 });

function el<T extends HTMLElement>(selector: string): T {
  return document.querySelector<T>(selector)!;
}

function choice(name: string): string {
  return document.querySelector<HTMLInputElement>(`input[name="${name}"]:checked`)!.value;
}

const canvas = el<HTMLCanvasElement>("#paper");
const ctx = canvas.getContext("2d")!;
const undoBtn = el<HTMLButtonElement>("#undo");
const redoBtn = el<HTMLButtonElement>("#redo");
const clearBtn = el<HTMLButtonElement>("#clear");
const playBtn = el<HTMLButtonElement>("#play");
const downloadBtn = el<HTMLButtonElement>("#download");

// Drawing state, not in the store: the shape in progress is not an undo step.
let drawing: Shape | null = null;
let drawingPointer = -1;

// Play state, not in the store: playing changes nothing in the sketch.
let playing = false;
let playShapes: Shape[] = [];
let playShown = 0;
let playTimer = 0;

function drawShape(c: CanvasRenderingContext2D, s: Shape) {
  const first = s.points[0];
  const last = s.points[s.points.length - 1];
  c.strokeStyle = s.color;
  c.fillStyle = s.color;
  c.lineWidth = s.width;
  c.lineCap = "round";
  c.lineJoin = "round";
  const isDot = s.points.every((p) => p.x === first.x && p.y === first.y);
  if (isDot) {
    c.beginPath();
    c.arc(first.x, first.y, s.width / 2, 0, Math.PI * 2);
    c.fill();
  } else if (s.tool === "rect") {
    c.strokeRect(
      Math.min(first.x, last.x),
      Math.min(first.y, last.y),
      Math.abs(last.x - first.x),
      Math.abs(last.y - first.y),
    );
  } else {
    c.beginPath();
    c.moveTo(first.x, first.y);
    for (const p of s.points.slice(1)) c.lineTo(p.x, p.y);
    c.stroke();
  }
}

function paint(c: CanvasRenderingContext2D, shapes: readonly Shape[]) {
  c.fillStyle = "#ffffff";
  c.fillRect(0, 0, W, H);
  for (const s of shapes) drawShape(c, s);
}

function render() {
  const shapes = playing ? playShapes.slice(0, playShown) : sketch.shapes;
  paint(ctx, shapes);
  if (drawing && !playing) drawShape(ctx, drawing);
}

function updateButtons() {
  undoBtn.disabled = playing || !log.canUndo;
  redoBtn.disabled = playing || !log.canRedo;
  clearBtn.disabled = playing;
  playBtn.disabled = playing;
  downloadBtn.disabled = playing;
}

function refresh() {
  render();
  updateButtons();
}

// Position on the paper, also when the page is scrolled or the canvas is scaled.
function toPaper(e: PointerEvent): Point {
  const r = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - r.left) * (W / r.width),
    y: (e.clientY - r.top) * (H / r.height),
  };
}

function addPoint(e: PointerEvent) {
  if (!drawing) return;
  const p = toPaper(e);
  if (drawing.tool === "pen") drawing.points.push(p);
  else drawing.points[1] = p;
}

function commit() {
  if (!drawing) return;
  const s = drawing;
  drawing = null;
  drawingPointer = -1;
  sketch.shapes = [...sketch.shapes, s];
  refresh();
}

canvas.addEventListener("pointerdown", (e) => {
  if (playing || drawing || e.button !== 0) return;
  e.preventDefault();
  const p = toPaper(e);
  drawing = {
    tool: choice("tool") as Tool,
    color: choice("color"),
    width: Number(choice("width")),
    points: [p, p],
  };
  drawingPointer = e.pointerId;
  // Keeps the events coming when the mouse leaves the paper.
  canvas.setPointerCapture(e.pointerId);
  render();
});

canvas.addEventListener("pointermove", (e) => {
  if (!drawing || e.pointerId !== drawingPointer) return;
  if (e.buttons === 0) {
    // The button was released where we did not see it.
    commit();
    return;
  }
  addPoint(e);
  render();
});

canvas.addEventListener("pointerup", (e) => {
  if (!drawing || e.pointerId !== drawingPointer) return;
  addPoint(e);
  commit();
});

canvas.addEventListener("pointercancel", (e) => {
  if (e.pointerId === drawingPointer) commit();
});

canvas.addEventListener("lostpointercapture", (e) => {
  if (e.pointerId === drawingPointer) commit();
});

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (drawing) {
      drawing = null;
      drawingPointer = -1;
      render();
    }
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

function undo() {
  if (playing || drawing) return;
  log.undo();
  refresh();
}

function redo() {
  if (playing || drawing) return;
  log.redo();
  refresh();
}

undoBtn.addEventListener("click", undo);
redoBtn.addEventListener("click", redo);

clearBtn.addEventListener("click", () => {
  if (playing || drawing || sketch.shapes.length === 0) return;
  sketch.shapes = [];
  refresh();
});

function stopPlay() {
  clearInterval(playTimer);
  playing = false;
  playShapes = [];
  playShown = 0;
  refresh();
}

playBtn.addEventListener("click", () => {
  if (playing || drawing || sketch.shapes.length === 0) return;
  playShapes = sketch.shapes;
  playShown = 0;
  playing = true;
  refresh();
  playTimer = window.setInterval(() => {
    playShown++;
    if (playShown >= playShapes.length) {
      stopPlay();
    } else {
      render();
    }
  }, 1000);
});

downloadBtn.addEventListener("click", () => {
  if (playing) return;
  const out = document.createElement("canvas");
  out.width = W;
  out.height = H;
  paint(out.getContext("2d")!, sketch.shapes);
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
});

sketch.subscribe(refresh);
