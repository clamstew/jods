import { store } from "jods";
import { history } from "jods/history";

type Point = { x: number; y: number };
type Tool = "pen" | "line" | "rect";
// One pen stroke, line, rectangle or dot. Lines and rectangles have two points: start and end.
type Item = { tool: Tool; color: string; width: number; points: Point[] };

const PAPER_W = 600;
const PAPER_H = 400;

// What is on the paper. Every write to it is one undo step.
const sketch = store({ items: [] as Item[] });
const steps = history(sketch, { maxEntries: 100000 });

// Choices and play state. Not in the history, so changing them is no undo step.
const ui = store({
  tool: "pen" as Tool,
  color: "#000000",
  width: 2,
  playing: false,
  shown: 0,
});

function byId<T extends HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

const canvas = byId<HTMLCanvasElement>("paper");
const ctx = canvas.getContext("2d")!;
const undoBtn = byId<HTMLButtonElement>("undo");
const redoBtn = byId<HTMLButtonElement>("redo");
const clearBtn = byId<HTMLButtonElement>("clear");
const playBtn = byId<HTMLButtonElement>("play");
const downloadBtn = byId<HTMLButtonElement>("download");

// The item being drawn right now. It is only added to the sketch when the button is released.
let current: { pointerId: number; item: Item } | null = null;

function toPaper(e: PointerEvent): Point {
  const r = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - r.left) * PAPER_W) / r.width,
    y: ((e.clientY - r.top) * PAPER_H) / r.height,
  };
}

function addPenPoint(points: Point[], p: Point) {
  const last = points[points.length - 1];
  if (p.x !== last.x || p.y !== last.y) points.push(p);
}

// Follows the mouse. Outside of the paper too, so drawing goes on when it comes back.
function track(e: PointerEvent) {
  if (!current) return;
  const item = current.item;
  if (item.tool === "pen") {
    for (const m of e.getCoalescedEvents()) addPenPoint(item.points, toPaper(m));
    addPenPoint(item.points, toPaper(e));
  } else {
    item.points[1] = toPaper(e);
  }
}

// Adds the drawing in progress to the sketch. One call is one undo step.
function commit() {
  if (!current) return;
  const item = current.item;
  current = null;
  sketch.items.push(item);
}

function drawItem(g: CanvasRenderingContext2D, item: Item) {
  g.strokeStyle = item.color;
  g.fillStyle = item.color;
  g.lineWidth = item.width;
  g.lineCap = "round";
  g.lineJoin = "round";
  const pts = item.points;
  const first = pts[0];
  if (pts.every((p) => p.x === first.x && p.y === first.y)) {
    // A click without a move: a dot
    g.beginPath();
    g.arc(first.x, first.y, item.width / 2, 0, Math.PI * 2);
    g.fill();
    return;
  }
  g.beginPath();
  if (item.tool === "pen") {
    g.moveTo(first.x, first.y);
    for (const p of pts.slice(1)) g.lineTo(p.x, p.y);
    g.stroke();
  } else if (item.tool === "line") {
    const [a, b] = pts;
    g.moveTo(a.x, a.y);
    g.lineTo(b.x, b.y);
    g.stroke();
  } else {
    const [a, b] = pts;
    g.moveTo(a.x, a.y);
    g.lineTo(b.x, a.y);
    g.lineTo(b.x, b.y);
    g.lineTo(a.x, b.y);
    g.closePath();
    g.stroke();
  }
}

function paint(g: CanvasRenderingContext2D, items: Item[], extra: Item | null) {
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, PAPER_W, PAPER_H);
  for (const item of items) drawItem(g, item);
  if (extra) drawItem(g, extra);
}

function render() {
  const playing = ui.playing;
  const items = playing ? sketch.items.slice(0, ui.shown) : sketch.items;
  const extra = playing || !current ? null : current.item;
  paint(ctx, items, extra);

  undoBtn.disabled = playing || !steps.canUndo;
  redoBtn.disabled = playing || !steps.canRedo;
  clearBtn.disabled = playing;
  playBtn.disabled = playing;
  downloadBtn.disabled = playing;
}

function undo() {
  if (ui.playing || !steps.canUndo) return;
  steps.undo();
  render();
}

function redo() {
  if (ui.playing || !steps.canRedo) return;
  steps.redo();
  render();
}

function clear() {
  if (ui.playing || sketch.items.length === 0) return;
  sketch.items = []; // one undo step
  render();
}

// The sketch comes back one item per second. The last item is the end of the play.
function play() {
  const count = sketch.items.length;
  if (ui.playing || count === 0) return;
  current = null;
  ui.shown = 0;
  ui.playing = true;
  for (let i = 1; i <= count; i++) {
    setTimeout(() => {
      ui.shown = i;
      if (i === count) ui.playing = false;
    }, i * 1000);
  }
  render();
}

function download() {
  if (ui.playing) return;
  const out = document.createElement("canvas");
  out.width = PAPER_W;
  out.height = PAPER_H;
  paint(out.getContext("2d")!, sketch.items, current ? current.item : null);
  const link = document.createElement("a");
  link.href = out.toDataURL("image/png");
  link.download = "sketch.png";
  link.click();
}

// Pointer events. The canvas captures the pointer, so the drawing follows it off the paper.
canvas.addEventListener("pointerdown", (e) => {
  if (ui.playing || e.button !== 0) return;
  e.preventDefault();
  commit(); // a stroke whose release was never seen
  canvas.setPointerCapture(e.pointerId);
  const p = toPaper(e);
  const tool = ui.tool;
  current = {
    pointerId: e.pointerId,
    item: {
      tool,
      color: ui.color,
      width: ui.width,
      points: tool === "pen" ? [p] : [p, p],
    },
  };
  render();
});

canvas.addEventListener("pointermove", (e) => {
  if (!current || e.pointerId !== current.pointerId) return;
  track(e);
  if (!(e.buttons & 1)) commit(); // the button was released without a signal
  render();
});

canvas.addEventListener("pointerup", (e) => {
  if (!current || e.pointerId !== current.pointerId) return;
  track(e);
  commit();
  render();
});

canvas.addEventListener("pointercancel", (e) => {
  if (!current || e.pointerId !== current.pointerId) return;
  commit();
  render();
});

// Radio buttons for the tool, color and width
for (const radio of document.querySelectorAll<HTMLInputElement>('input[type="radio"]')) {
  radio.addEventListener("change", () => {
    if (!radio.checked) return;
    if (radio.name === "tool") ui.tool = radio.value as Tool;
    else if (radio.name === "color") ui.color = radio.value;
    else ui.width = Number(radio.value);
    render();
  });
}

undoBtn.addEventListener("click", undo);
redoBtn.addEventListener("click", redo);
clearBtn.addEventListener("click", clear);
playBtn.addEventListener("click", play);
downloadBtn.addEventListener("click", download);

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    // Gives up what is being drawn. It is gone.
    if (current) {
      current = null;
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

sketch.subscribe(render, { skipInitialCall: true });
ui.subscribe(render, { skipInitialCall: true });
render();
