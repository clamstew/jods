import { onUpdate, store } from "jods";

type Point = { x: number; y: number };
type Tool = "pen" | "line" | "rect";
// A pen stroke has one point per mouse position (one point = a dot).
// A line or rectangle has two points: where the button was pressed, and where it is now.
type Shape = { tool: Tool; color: string; width: number; points: Point[] };

const W = 600;
const H = 400;

// Settings and the things the view depends on. Writing to these repaints the paper.
const view = store({
  tool: "pen" as Tool,
  color: "#000000",
  width: 2,
  playing: false,
  frame: 0, // changes whenever the paper must be painted again
});

// The sketch. Arrays are never changed in place: every change makes a new array,
// so the undo and redo stacks can keep the old ones.
let shapes: Shape[] = [];
let undoStack: Shape[][] = [];
let redoStack: Shape[][] = [];
let drawing: Shape | null = null; // what the mouse is drawing right now
let shown: Shape[] | null = null; // during Play: the part of the sketch on the paper; null = all

function $<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`Missing ${selector}`);
  return element;
}

const paper = $<HTMLCanvasElement>("#paper");
const ctx = paper.getContext("2d")!;
const undoButton = $<HTMLButtonElement>("#undo");
const redoButton = $<HTMLButtonElement>("#redo");
const clearButton = $<HTMLButtonElement>("#clear");
const playButton = $<HTMLButtonElement>("#play");
const downloadButton = $<HTMLButtonElement>("#download");
const toolRadios = document.querySelectorAll<HTMLInputElement>('input[name="tool"]');
const colorRadios = document.querySelectorAll<HTMLInputElement>('input[name="color"]');
const widthRadios = document.querySelectorAll<HTMLInputElement>('input[name="width"]');

function refresh() {
  view.frame++;
}

// ---- Painting ----

function drawShape(c: CanvasRenderingContext2D, s: Shape) {
  c.strokeStyle = s.color;
  c.fillStyle = s.color;
  c.lineWidth = s.width;
  c.lineCap = "round";
  c.lineJoin = "round";
  const p = s.points;
  c.beginPath();
  if (s.tool === "pen") {
    if (p.length === 1) {
      // A click without movement: a dot
      c.arc(p[0].x, p[0].y, s.width / 2, 0, Math.PI * 2);
      c.fill();
      return;
    }
    c.moveTo(p[0].x, p[0].y);
    for (let i = 1; i < p.length; i++) c.lineTo(p[i].x, p[i].y);
    c.stroke();
    return;
  }
  if (p.length < 2) return;
  const [a, b] = p;
  if (s.tool === "line") {
    c.moveTo(a.x, a.y);
    c.lineTo(b.x, b.y);
  } else {
    // Works in every direction: the rectangle is from the smaller to the bigger coordinates
    c.rect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y));
  }
  c.stroke();
}

// White paper, then the shapes in drawing order
function paint(c: CanvasRenderingContext2D, list: Shape[]) {
  c.fillStyle = "#ffffff";
  c.fillRect(0, 0, W, H);
  for (const s of list) drawShape(c, s);
}

function render() {
  void view.frame;
  const { playing, tool, color, width } = view;

  paint(ctx, shown ?? shapes);
  if (drawing) drawShape(ctx, drawing);

  undoButton.disabled = playing || undoStack.length === 0;
  redoButton.disabled = playing || redoStack.length === 0;
  clearButton.disabled = playing;
  playButton.disabled = playing;
  downloadButton.disabled = playing;

  for (const r of toolRadios) r.checked = r.value === tool;
  for (const r of colorRadios) r.checked = r.value === color;
  for (const r of widthRadios) r.checked = Number(r.value) === width;
}

onUpdate(view, render);

// ---- Changing the sketch ----

function commit(s: Shape) {
  undoStack.push(shapes);
  shapes = [...shapes, s];
  redoStack = [];
  refresh();
}

function undo() {
  if (view.playing || drawing || undoStack.length === 0) return;
  redoStack.push(shapes);
  shapes = undoStack.pop()!;
  refresh();
}

function redo() {
  if (view.playing || drawing || redoStack.length === 0) return;
  undoStack.push(shapes);
  shapes = redoStack.pop()!;
  refresh();
}

function clear() {
  if (view.playing || drawing || shapes.length === 0) return;
  undoStack.push(shapes);
  shapes = [];
  redoStack = [];
  refresh();
}

function play() {
  if (view.playing || drawing || shapes.length === 0) return;
  const all = shapes;
  let n = 0;
  shown = [];
  view.playing = true;

  // The first shape after one second, then one more each second
  const next = () => {
    n++;
    shown = all.slice(0, n);
    if (n === all.length) {
      shown = null; // the sketch is as before
      view.playing = false;
    } else {
      refresh();
      window.setTimeout(next, 1000);
    }
  };
  window.setTimeout(next, 1000);
}

function download() {
  if (view.playing || drawing) return;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  paint(canvas.getContext("2d")!, shapes);
  const link = document.createElement("a");
  link.href = canvas.toDataURL("image/png");
  link.download = "sketch.png";
  link.click();
}

// ---- Mouse ----

// Position on the paper in paper pixels, also when the page is scrolled
function pointOn(e: MouseEvent): Point {
  const r = paper.getBoundingClientRect();
  const sx = W / paper.clientWidth;
  const sy = H / paper.clientHeight;
  return {
    x: (e.clientX - r.left - paper.clientLeft) * sx,
    y: (e.clientY - r.top - paper.clientTop) * sy,
  };
}

// The mouse is at p: extend the pen line, or move the end of a line or rectangle
function moveTo(p: Point) {
  if (!drawing) return;
  if (drawing.tool === "pen") {
    const pts = drawing.points;
    const last = pts[pts.length - 1];
    if (last.x !== p.x || last.y !== p.y) pts.push(p);
  } else {
    drawing.points[1] = p;
  }
}

// The button was released, or the drawing was lost: keep it unless it has no size
function finish() {
  const s = drawing;
  drawing = null;
  if (!s) return;
  const [a, b] = s.points;
  const empty = s.tool !== "pen" && a.x === b.x && a.y === b.y;
  if (empty) refresh();
  else commit(s);
}

paper.addEventListener("pointerdown", (e) => {
  if (e.button !== 0 || view.playing) return;
  e.preventDefault();
  if (drawing) finish(); // a release we did not see
  const p = pointOn(e);
  drawing = {
    tool: view.tool,
    color: view.color,
    width: view.width,
    points: [p, { ...p }],
  };
  refresh();
});

// Listening on the window: drawing goes on outside the paper, and the release counts there too
window.addEventListener("pointermove", (e) => {
  if (!drawing) return;
  if ((e.buttons & 1) === 0) {
    finish(); // the button is already up
    refresh();
    return;
  }
  moveTo(pointOn(e));
  refresh();
});

window.addEventListener("pointerup", (e) => {
  if (!drawing || e.button !== 0) return;
  moveTo(pointOn(e));
  finish();
});

window.addEventListener("pointercancel", () => {
  if (!drawing) return;
  finish();
});

// ---- Keys ----

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (drawing) {
      drawing = null;
      refresh();
    }
    return;
  }
  if (!e.ctrlKey) return;
  const key = e.key.toLowerCase();
  if (key === "z") {
    e.preventDefault();
    undo();
  } else if (key === "y") {
    e.preventDefault();
    redo();
  }
});

// ---- Buttons and choices ----

undoButton.addEventListener("click", undo);
redoButton.addEventListener("click", redo);
clearButton.addEventListener("click", clear);
playButton.addEventListener("click", play);
downloadButton.addEventListener("click", download);

for (const r of toolRadios) {
  r.addEventListener("change", () => {
    view.tool = r.value as Tool;
  });
}
for (const r of colorRadios) {
  r.addEventListener("change", () => {
    view.color = r.value;
  });
}
for (const r of widthRadios) {
  r.addEventListener("change", () => {
    view.width = Number(r.value);
  });
}
