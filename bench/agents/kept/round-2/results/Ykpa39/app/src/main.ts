import { store } from "jods";
import { history } from "jods/history";
import { batch } from "jods/batch";

type Point = { x: number; y: number };
type Tool = "pen" | "line" | "rect";
type Shape = { tool: Tool; color: string; width: number; points: Point[] };

const PAPER_W = 600;
const PAPER_H = 400;

// The drawing. Every write to it is one undo step.
const doc = store({ items: [] as Shape[] });
const docHistory = history(doc, { maxEntries: 1000 });

// Choices and playback state. Not in the history, so undo does not touch them.
const ui = store({
  tool: "pen" as Tool,
  color: "#000000",
  width: 2,
  playing: false,
  shown: 0,
});

function $<T extends Element>(selector: string): T {
  const el = document.querySelector<T>(selector);
  if (!el) throw new Error(`Missing element: ${selector}`);
  return el;
}

const canvas = $<HTMLCanvasElement>("#sketch");
const ctx = canvas.getContext("2d")!;
const undoBtn = $<HTMLButtonElement>("#undo");
const redoBtn = $<HTMLButtonElement>("#redo");
const clearBtn = $<HTMLButtonElement>("#clear");
const playBtn = $<HTMLButtonElement>("#play");
const downloadBtn = $<HTMLButtonElement>("#download");
const toolRadios = Array.from(document.querySelectorAll<HTMLInputElement>('input[name="tool"]'));
const colorRadios = Array.from(document.querySelectorAll<HTMLInputElement>('input[name="color"]'));
const widthRadios = Array.from(document.querySelectorAll<HTMLInputElement>('input[name="width"]'));

// The line or rectangle, or pen stroke, being drawn right now. Not in the store until released.
let draft: Shape | null = null;
let timer = 0;

function pos(e: PointerEvent): Point {
  const r = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - r.left) * (canvas.width / r.width),
    y: (e.clientY - r.top) * (canvas.height / r.height),
  };
}

function drawShape(c: CanvasRenderingContext2D, s: Shape) {
  c.strokeStyle = s.color;
  c.fillStyle = s.color;
  c.lineWidth = s.width;
  c.lineCap = "round";
  c.lineJoin = "round";
  const [a, b] = s.points;
  if (!a) return;
  if (s.tool === "pen") {
    if (s.points.length === 1) {
      c.beginPath();
      c.arc(a.x, a.y, s.width / 2, 0, Math.PI * 2);
      c.fill();
      return;
    }
    c.beginPath();
    c.moveTo(a.x, a.y);
    for (const p of s.points.slice(1)) c.lineTo(p.x, p.y);
    c.stroke();
    return;
  }
  if (!b) return;
  if (s.tool === "line") {
    c.beginPath();
    c.moveTo(a.x, a.y);
    c.lineTo(b.x, b.y);
    c.stroke();
  } else {
    c.strokeRect(
      Math.min(a.x, b.x),
      Math.min(a.y, b.y),
      Math.abs(b.x - a.x),
      Math.abs(b.y - a.y),
    );
  }
}

// Sync buttons and radio buttons with the state.
function updateControls() {
  const busy = ui.playing;
  undoBtn.disabled = busy || !docHistory.canUndo;
  redoBtn.disabled = busy || !docHistory.canRedo;
  clearBtn.disabled = busy;
  playBtn.disabled = busy;
  downloadBtn.disabled = busy;
  for (const r of toolRadios) r.checked = r.value === ui.tool;
  for (const r of colorRadios) r.checked = r.value === ui.color;
  for (const r of widthRadios) r.checked = Number(r.value) === ui.width;
}

// Draw the whole paper: what is on it, what is being drawn, and the playback state.
function render() {
  const items = ui.playing ? doc.items.slice(0, ui.shown) : doc.items;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, PAPER_W, PAPER_H);
  for (const s of items) drawShape(ctx, s);
  if (draft) drawShape(ctx, draft);
  updateControls();
}

// One write to the drawing = one undo step. End the previous step first, and this one after.
function writeDrawing(change: () => void) {
  docHistory.flush();
  batch(doc, change);
  docHistory.flush();
}

function commit(s: Shape) {
  writeDrawing(() => {
    doc.items.push(s);
  });
}

function undo() {
  if (ui.playing) return;
  docHistory.undo();
  render();
}

function redo() {
  if (ui.playing) return;
  docHistory.redo();
  render();
}

function clearPaper() {
  if (ui.playing || doc.items.length === 0) return;
  writeDrawing(() => {
    doc.items.length = 0;
  });
  render();
}

function play() {
  if (ui.playing || doc.items.length === 0) return;
  draft = null;
  const total = doc.items.length;
  ui.shown = 0;
  ui.playing = true;
  render();
  timer = window.setInterval(() => {
    ui.shown += 1;
    if (ui.shown >= total) {
      window.clearInterval(timer);
      ui.playing = false;
      ui.shown = 0;
    }
    render();
  }, 1000);
}

function download() {
  if (ui.playing) return;
  const out = document.createElement("canvas");
  out.width = PAPER_W;
  out.height = PAPER_H;
  const octx = out.getContext("2d")!;
  octx.fillStyle = "#ffffff";
  octx.fillRect(0, 0, PAPER_W, PAPER_H);
  for (const s of doc.items) drawShape(octx, s);
  const a = document.createElement("a");
  a.href = out.toDataURL("image/png");
  a.download = "sketch.png";
  document.body.append(a);
  a.click();
  a.remove();
}

// Add a point to the draft. A pen adds a point; a line or rectangle moves its second corner.
function track(p: Point) {
  if (!draft) return;
  if (draft.tool === "pen") {
    draft.points.push(p);
  } else {
    draft.points[1] = p;
  }
}

// Release (or cancel, or lose the pointer): keep what was drawn, if anything.
function finish(e?: PointerEvent) {
  if (!draft) return;
  if (e) track(pos(e));
  const s = draft;
  draft = null;
  const [a, b] = s.points;
  const moved = !!a && !!b && (a.x !== b.x || a.y !== b.y);
  if (s.tool === "pen" || moved) commit(s);
  render();
}

// Drawing with the mouse. Pointer capture keeps the events coming when the mouse leaves the paper.
canvas.addEventListener("pointerdown", (e) => {
  if (ui.playing || draft || e.button !== 0) return;
  canvas.setPointerCapture(e.pointerId);
  const p = pos(e);
  draft = {
    tool: ui.tool,
    color: ui.color,
    width: ui.width,
    points: ui.tool === "pen" ? [p] : [p, { ...p }],
  };
  render();
});

canvas.addEventListener("pointermove", (e) => {
  if (!draft) return;
  track(pos(e));
  render();
});

canvas.addEventListener("pointerup", (e) => finish(e));
canvas.addEventListener("pointercancel", (e) => finish(e));
canvas.addEventListener("lostpointercapture", () => finish());

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (draft) {
      draft = null;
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

undoBtn.addEventListener("click", () => undo());
redoBtn.addEventListener("click", () => redo());
clearBtn.addEventListener("click", () => clearPaper());
playBtn.addEventListener("click", () => play());
downloadBtn.addEventListener("click", () => download());

for (const r of toolRadios) {
  r.addEventListener("change", () => {
    ui.tool = r.value as Tool;
    render();
  });
}
for (const r of colorRadios) {
  r.addEventListener("change", () => {
    ui.color = r.value;
    render();
  });
}
for (const r of widthRadios) {
  r.addEventListener("change", () => {
    ui.width = Number(r.value);
    render();
  });
}

render();
