import { store } from "jods";
import { history } from "jods/history";

type Color = "#000000" | "#ff0000" | "#0000ff";
type Tool = "pen" | "line" | "rect";
type Point = { x: number; y: number };
type Style = { color: Color; width: number };
type Item =
  | ({ kind: "pen"; points: Point[] } & Style)
  | ({ kind: "line"; from: Point; to: Point } & Style)
  | ({ kind: "rect"; from: Point; to: Point } & Style);

const W = 600;
const H = 400;

// The choices for what is drawn next. Not in history.
const ui = store({ tool: "pen" as Tool, color: "#000000" as Color, width: 2 });
// What is on the paper. Each write to `items` is one undo step.
const sketch = store({ items: [] as Item[] });
const steps = history(sketch, { maxEntries: 1000 });
// Playback. Not in history; while `on`, the paper shows only the first `shown` items.
const play = store({ on: false, shown: 0 });

function $<T extends Element>(id: string): T {
  return document.querySelector<T>(`#${id}`)!;
}
const canvas = $<HTMLCanvasElement>("paper");
const ctx = canvas.getContext("2d")!;
const undoBtn = $<HTMLButtonElement>("undo");
const redoBtn = $<HTMLButtonElement>("redo");
const clearBtn = $<HTMLButtonElement>("clear");
const playBtn = $<HTMLButtonElement>("play");
const downloadBtn = $<HTMLButtonElement>("download");

// The stroke in progress. It is not in the store until the button is released.
let draft: Item | null = null;
// The pointer that is drawing, or null when nothing is being drawn.
let pointerId: number | null = null;
let timer = 0;

function paintItem(c: CanvasRenderingContext2D, item: Item) {
  c.strokeStyle = item.color;
  c.fillStyle = item.color;
  c.lineWidth = item.width;
  c.lineCap = "round";
  c.lineJoin = "round";
  if (item.kind === "pen") {
    if (item.points.length === 1) {
      // A click without moving: a dot
      const p = item.points[0];
      c.beginPath();
      c.arc(p.x, p.y, item.width / 2, 0, Math.PI * 2);
      c.fill();
      return;
    }
    // One path through all points, so a fast mouse leaves no gaps
    c.beginPath();
    c.moveTo(item.points[0].x, item.points[0].y);
    for (const p of item.points.slice(1)) c.lineTo(p.x, p.y);
    c.stroke();
  } else if (item.kind === "line") {
    c.beginPath();
    c.moveTo(item.from.x, item.from.y);
    c.lineTo(item.to.x, item.to.y);
    c.stroke();
  } else {
    const x = Math.min(item.from.x, item.to.x);
    const y = Math.min(item.from.y, item.to.y);
    c.strokeRect(x, y, Math.abs(item.to.x - item.from.x), Math.abs(item.to.y - item.from.y));
  }
}

// Paints the paper onto any 600x400 context: white, then the items, then the stroke in progress.
function paintPaper(c: CanvasRenderingContext2D) {
  c.fillStyle = "#ffffff";
  c.fillRect(0, 0, W, H);
  const list = play.on ? sketch.items.slice(0, play.shown) : sketch.items;
  for (const item of list) paintItem(c, item);
  if (draft) paintItem(c, draft);
}

// Redraws the paper and sets which buttons can be used.
function update() {
  paintPaper(ctx);
  const busy = play.on;
  const empty = sketch.items.length === 0;
  undoBtn.disabled = busy || !steps.canUndo;
  redoBtn.disabled = busy || !steps.canRedo;
  clearBtn.disabled = busy || empty;
  playBtn.disabled = busy || empty || pointerId !== null;
  downloadBtn.disabled = busy;
}

// jods calls this after each write to the sketch. The history step is recorded
// around the same time, so the buttons are checked once more after a microtask.
sketch.subscribe(() => {
  update();
  queueMicrotask(update);
});
play.subscribe(() => update(), { skipInitialCall: true });

function toPaper(e: PointerEvent): Point {
  const r = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - r.left) * (W / r.width),
    y: (e.clientY - r.top) * (H / r.height),
  };
}

function commit(item: Item) {
  // A new array each time, so each write is one history step
  sketch.items = [...sketch.items, item];
}

// Moves the stroke in progress to the pointer position.
function track(e: PointerEvent) {
  if (!draft) return;
  const p = toPaper(e);
  if (draft.kind === "pen") {
    // Same point as the last one: nothing new. A click alone keeps one point, a dot.
    const last = draft.points[draft.points.length - 1];
    if (last.x !== p.x || last.y !== p.y) draft.points.push(p);
  } else {
    draft.to = p;
  }
}

function endDrawing() {
  if (pointerId !== null && canvas.hasPointerCapture(pointerId)) {
    canvas.releasePointerCapture(pointerId);
  }
  draft = null;
  pointerId = null;
}

canvas.addEventListener("pointerdown", e => {
  if (e.button !== 0 || play.on || pointerId !== null) return;
  e.preventDefault();
  const p = toPaper(e);
  const { color, width } = ui;
  if (ui.tool === "pen") {
    draft = { kind: "pen", color, width, points: [p] };
  } else if (ui.tool === "line") {
    draft = { kind: "line", color, width, from: p, to: p };
  } else {
    draft = { kind: "rect", color, width, from: p, to: p };
  }
  pointerId = e.pointerId;
  // Keeps the events coming when the mouse leaves the paper, and when it is released outside
  canvas.setPointerCapture(e.pointerId);
  update();
});

canvas.addEventListener("pointermove", e => {
  if (e.pointerId !== pointerId || !draft) return;
  track(e);
  paintPaper(ctx);
});

function finish(e: PointerEvent) {
  if (e.pointerId !== pointerId || !draft) return;
  track(e);
  const d = draft;
  endDrawing();
  // A line or rectangle with no size is not drawn. A pen dot is.
  if (d.kind === "pen" || d.from.x !== d.to.x || d.from.y !== d.to.y) {
    commit(d);
  }
  update();
}

canvas.addEventListener("pointerup", finish);
canvas.addEventListener("pointercancel", finish);
canvas.addEventListener("lostpointercapture", finish);

window.addEventListener("keydown", e => {
  if (e.key === "Escape") {
    // Gives up the stroke in progress; it is not committed
    if (pointerId !== null) {
      endDrawing();
      update();
    }
    return;
  }
  if (!(e.ctrlKey || e.metaKey)) return;
  const key = e.key.toLowerCase();
  if (key === "z" && !e.shiftKey) {
    e.preventDefault();
    undo();
  } else if (key === "y") {
    e.preventDefault();
    redo();
  }
});

function undo() {
  if (play.on) return;
  steps.undo();
  update();
}

function redo() {
  if (play.on) return;
  steps.redo();
  update();
}

function clear() {
  if (play.on || sketch.items.length === 0) return;
  sketch.items = [];
  update();
}

function stopPlay() {
  window.clearInterval(timer);
  play.shown = 0;
  play.on = false;
  update();
}

function startPlay() {
  const total = sketch.items.length;
  if (play.on || pointerId !== null || total === 0) return;
  play.shown = 0;
  play.on = true;
  update();
  // One more item each second, starting after the first second
  timer = window.setInterval(() => {
    play.shown += 1;
    if (play.shown >= total) stopPlay();
  }, 1000);
}

function download() {
  if (play.on) return;
  const out = document.createElement("canvas");
  out.width = W;
  out.height = H;
  paintPaper(out.getContext("2d")!);
  const link = document.createElement("a");
  link.href = out.toDataURL("image/png");
  link.download = "sketch.png";
  document.body.append(link);
  link.click();
  link.remove();
}

undoBtn.addEventListener("click", undo);
redoBtn.addEventListener("click", redo);
clearBtn.addEventListener("click", clear);
playBtn.addEventListener("click", startPlay);
downloadBtn.addEventListener("click", download);

document.querySelectorAll<HTMLInputElement>('input[name="tool"]').forEach(input => {
  input.addEventListener("change", () => {
    ui.tool = input.value as Tool;
  });
});
document.querySelectorAll<HTMLInputElement>('input[name="color"]').forEach(input => {
  input.addEventListener("change", () => {
    ui.color = input.value as Color;
  });
});
document.querySelectorAll<HTMLInputElement>('input[name="width"]').forEach(input => {
  input.addEventListener("change", () => {
    ui.width = Number(input.value);
  });
});

update();
