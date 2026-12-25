import { store } from "jods";
import { history } from "jods/history";

type Tool = "pen" | "line" | "rect";
type Point = { x: number; y: number };
type Style = { color: string; width: number };
type Pen = Style & { kind: "pen"; points: Point[] };
type Shape = Style & { kind: "line" | "rect"; from: Point; to: Point };
type Item = Pen | Shape;

const PAPER_W = 600;
const PAPER_H = 400;

function el<T extends Element>(selector: string): T {
  const found = document.querySelector<T>(selector);
  if (!found) throw new Error(`Missing element ${selector}`);
  return found;
}

const canvas = el<HTMLCanvasElement>("#paper");
canvas.width = PAPER_W;
canvas.height = PAPER_H;
const ctx = canvas.getContext("2d")!;
const undoBtn = el<HTMLButtonElement>("#undo");
const redoBtn = el<HTMLButtonElement>("#redo");
const clearBtn = el<HTMLButtonElement>("#clear");
const playBtn = el<HTMLButtonElement>("#play");
const downloadBtn = el<HTMLButtonElement>("#download");

// Committed drawing. Every write here is one undo step.
const sketch = store({ items: [] as Item[] });
// Choices and playback. Not part of the undo history.
const ui = store({
  tool: "pen" as Tool,
  color: "#000000",
  width: 2,
  playing: false,
  shown: 0,
});
const steps = history(sketch, { maxEntries: 100000 });

// The line or rectangle being drawn right now. It is not in the store until the button is released.
let drag: { item: Item; pointerId: number } | null = null;

const idle = (): boolean => !ui.playing && drag === null;

function drawItem(item: Item): void {
  ctx.strokeStyle = item.color;
  ctx.fillStyle = item.color;
  ctx.lineWidth = item.width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  if (item.kind === "pen") {
    const pts = item.points;
    if (pts.length === 1) {
      // A dot
      ctx.arc(pts[0].x, pts[0].y, item.width / 2, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();
  } else if (item.kind === "line") {
    ctx.moveTo(item.from.x, item.from.y);
    ctx.lineTo(item.to.x, item.to.y);
    ctx.stroke();
  } else {
    const x = Math.min(item.from.x, item.to.x);
    const y = Math.min(item.from.y, item.to.y);
    const w = Math.abs(item.to.x - item.from.x);
    const h = Math.abs(item.to.y - item.from.y);
    ctx.rect(x, y, w, h);
    ctx.stroke();
  }
}

function draw(): void {
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, PAPER_W, PAPER_H);
  const count = ui.playing ? ui.shown : sketch.items.length;
  for (const item of sketch.items.slice(0, count)) drawItem(item);
  if (drag && !ui.playing) drawItem(drag.item);
}

function refresh(): void {
  const busy = !idle();
  const empty = sketch.items.length === 0;
  undoBtn.disabled = busy || !steps.canUndo;
  redoBtn.disabled = busy || !steps.canRedo;
  clearBtn.disabled = busy || empty;
  playBtn.disabled = busy || empty;
  downloadBtn.disabled = ui.playing;
}

function sync(): void {
  refresh();
  draw();
}

// Paper coordinates, also when the page is scrolled or the canvas is shown at another size
function toPaper(e: MouseEvent): Point {
  const r = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - r.left) * (PAPER_W / r.width),
    y: (e.clientY - r.top) * (PAPER_H / r.height),
  };
}

canvas.addEventListener("pointerdown", (e) => {
  if (e.button !== 0 || !idle()) return;
  const p = toPaper(e);
  const style: Style = { color: ui.color, width: ui.width };
  const tool = ui.tool;
  const item: Item =
    tool === "pen"
      ? { kind: "pen", ...style, points: [p] }
      : { kind: tool, ...style, from: p, to: p };
  drag = { item, pointerId: e.pointerId };
  // Keep receiving moves when the mouse leaves the paper, and the release when it is outside
  canvas.setPointerCapture(e.pointerId);
  sync();
});

canvas.addEventListener("pointermove", (e) => {
  if (!drag || e.pointerId !== drag.pointerId) return;
  const item = drag.item;
  if (item.kind === "pen") {
    // Coalesced events fill in the moves between frames; each point is joined to the previous one
    const moves = e.getCoalescedEvents();
    for (const m of moves.length ? moves : [e]) item.points.push(toPaper(m));
  } else {
    item.to = toPaper(e);
  }
  draw();
});

function finishDrag(): void {
  if (!drag) return;
  const { item } = drag;
  drag = null;
  // A line or rectangle without any movement is nothing; a pen dot is kept
  const moved = item.kind === "pen" || item.from.x !== item.to.x || item.from.y !== item.to.y;
  if (moved) sketch.items = [...sketch.items, item];
  sync();
}

canvas.addEventListener("pointerup", (e) => {
  if (drag && e.pointerId === drag.pointerId) finishDrag();
});
canvas.addEventListener("pointercancel", (e) => {
  if (drag && e.pointerId === drag.pointerId) finishDrag();
});
// Fires after the release, or when the capture is lost some other way
canvas.addEventListener("lostpointercapture", (e) => {
  if (drag && e.pointerId === drag.pointerId) finishDrag();
});

function cancelDrag(): void {
  if (!drag) return;
  const id = drag.pointerId;
  drag = null;
  if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
  sync();
}

function undo(): void {
  if (!idle()) return;
  steps.undo();
  sync();
}

function redo(): void {
  if (!idle()) return;
  steps.redo();
  sync();
}

undoBtn.addEventListener("click", undo);
redoBtn.addEventListener("click", redo);

clearBtn.addEventListener("click", () => {
  if (!idle() || sketch.items.length === 0) return;
  sketch.items = [];
  sync();
});

function playStep(): void {
  window.setTimeout(() => {
    ui.shown = ui.shown + 1;
    if (ui.shown >= sketch.items.length) ui.playing = false;
    else playStep();
    sync();
  }, 1000);
}

playBtn.addEventListener("click", () => {
  if (!idle() || sketch.items.length === 0) return;
  ui.shown = 0;
  ui.playing = true;
  playStep();
  sync();
});

downloadBtn.addEventListener("click", () => {
  if (ui.playing) return;
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "sketch.png";
    document.body.append(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, "image/png");
});

for (const input of document.querySelectorAll<HTMLInputElement>('input[type="radio"]')) {
  input.addEventListener("change", () => {
    if (input.name === "tool") ui.tool = input.value as Tool;
    else if (input.name === "color") ui.color = input.value;
    else if (input.name === "width") ui.width = Number(input.value);
  });
}

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    cancelDrag();
    return;
  }
  if (!e.ctrlKey) return;
  const key = e.key.toLowerCase();
  if (key === "z" && !e.shiftKey) {
    e.preventDefault();
    undo();
  } else if (key === "y") {
    e.preventDefault();
    redo();
  }
});

sketch.subscribe(sync);
ui.subscribe(sync);
