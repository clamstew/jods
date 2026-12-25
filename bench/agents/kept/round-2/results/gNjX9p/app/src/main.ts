import { store } from "jods";
import { history } from "jods/history";
import { batch } from "jods/batch";

const W = 600;
const H = 400;

type Tool = "pen" | "line" | "rect";
interface Point {
  x: number;
  y: number;
}
// A pen stroke has one point per move (a single point is a dot).
// A line or rectangle has two points: start and current end.
interface Shape {
  tool: Tool;
  color: string;
  width: number;
  points: Point[];
}

// The drawing. Every write here is one undo step.
const doc = store({ shapes: [] as Shape[] });
const hist = history(doc);

// UI state. Not in the history.
const ui = store({
  tool: "pen" as Tool,
  color: "#000000",
  width: 2,
  playing: false,
  playShown: 0,
});

// The shape being drawn right now. It is not in the store until the button is released,
// so each mouse move does not make an undo step.
let draft: Shape | null = null;

function byId<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`missing #${id}`);
  return el as T;
}

const canvas = byId<HTMLCanvasElement>("paper");
const ctx = canvas.getContext("2d")!;
const undoBtn = byId<HTMLButtonElement>("undo");
const redoBtn = byId<HTMLButtonElement>("redo");
const clearBtn = byId<HTMLButtonElement>("clear");
const playBtn = byId<HTMLButtonElement>("play");
const downloadBtn = byId<HTMLButtonElement>("download");

function checkedValue(name: string): string {
  const el = document.querySelector<HTMLInputElement>(`input[name="${name}"]:checked`);
  return el ? el.value : "";
}

function drawShape(s: Shape) {
  ctx.strokeStyle = s.color;
  ctx.fillStyle = s.color;
  ctx.lineWidth = s.width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const [a, b] = s.points;
  if (s.tool === "pen") {
    // Round dot at the first point: this is what a click without movement leaves.
    ctx.beginPath();
    ctx.arc(a.x, a.y, s.width / 2, 0, Math.PI * 2);
    ctx.fill();
    if (s.points.length > 1) {
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      for (const p of s.points.slice(1)) ctx.lineTo(p.x, p.y);
      ctx.stroke();
    }
  } else if (s.tool === "line") {
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  } else {
    ctx.strokeRect(
      Math.min(a.x, b.x),
      Math.min(a.y, b.y),
      Math.abs(b.x - a.x),
      Math.abs(b.y - a.y),
    );
  }
}

function draw() {
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);
  // While playing, show only the first playShown shapes.
  const shown = ui.playing ? doc.shapes.slice(0, ui.playShown) : doc.shapes;
  for (const s of shown) drawShape(s);
  if (draft && !ui.playing) drawShape(draft);
}

// Redraws the paper and sets which buttons are enabled.
function refresh() {
  draw();
  const busy = ui.playing;
  undoBtn.disabled = busy || !hist.canUndo;
  redoBtn.disabled = busy || !hist.canRedo;
  clearBtn.disabled = busy;
  playBtn.disabled = busy;
  downloadBtn.disabled = busy;
}

// Position in paper pixels (0..600, 0..400), not clamped.
function rawPoint(e: PointerEvent): Point {
  const r = canvas.getBoundingClientRect();
  const x = e.clientX - r.left - canvas.clientLeft;
  const y = e.clientY - r.top - canvas.clientTop;
  return {
    x: x * (W / canvas.clientWidth),
    y: y * (H / canvas.clientHeight),
  };
}

function inside(p: Point): boolean {
  return p.x >= 0 && p.x <= W && p.y >= 0 && p.y <= H;
}

function clampPoint(p: Point): Point {
  return {
    x: Math.min(W, Math.max(0, p.x)),
    y: Math.min(H, Math.max(0, p.y)),
  };
}

canvas.addEventListener("pointerdown", (e) => {
  if (e.button !== 0 || ui.playing || draft) return;
  e.preventDefault();
  const p = clampPoint(rawPoint(e));
  const tool = ui.tool;
  draft = {
    tool,
    color: ui.color,
    width: ui.width,
    points: tool === "pen" ? [p] : [p, { ...p }],
  };
  // Keep receiving moves and the release when the mouse leaves the paper.
  canvas.setPointerCapture(e.pointerId);
  refresh();
});

canvas.addEventListener("pointermove", (e) => {
  const d = draft;
  if (!d) return;
  const raw = rawPoint(e);
  if (d.tool === "pen") {
    // Outside the paper nothing is added. When the mouse is back, the stroke
    // continues with a straight segment from the last point inside.
    if (!inside(raw)) return;
    d.points.push(raw);
  } else {
    // Line and rectangle follow the mouse, limited to the paper.
    d.points[1] = clampPoint(raw);
  }
  refresh();
});

// Button released (also outside the paper), or the capture was lost: the shape is committed.
function finish(e: PointerEvent) {
  const d = draft;
  if (!d) return;
  draft = null;
  if (d.tool !== "pen") d.points[1] = clampPoint(rawPoint(e));
  const [a, b] = d.points;
  // A line or rectangle with no length is not drawn and makes no undo step.
  if (d.tool !== "pen" && a.x === b.x && a.y === b.y) {
    refresh();
    return;
  }
  doc.shapes.push(d);
  refresh();
}

canvas.addEventListener("pointerup", finish);
canvas.addEventListener("pointercancel", finish);
canvas.addEventListener("lostpointercapture", finish);

function undo() {
  if (ui.playing || draft || !hist.canUndo) return;
  hist.undo();
  refresh();
}

function redo() {
  if (ui.playing || draft || !hist.canRedo) return;
  hist.redo();
  refresh();
}

function clear() {
  if (ui.playing || draft || doc.shapes.length === 0) return;
  batch(doc, () => {
    doc.shapes = [];
  });
  refresh();
}

function play() {
  if (ui.playing || draft || doc.shapes.length === 0) return;
  ui.playing = true;
  ui.playShown = 0;
  refresh();
  // The first shape after one second, then one more each second.
  const step = () => {
    ui.playShown += 1;
    if (ui.playShown >= doc.shapes.length) {
      ui.playing = false;
      ui.playShown = 0;
    }
    refresh();
    if (ui.playing) setTimeout(step, 1000);
  };
  setTimeout(step, 1000);
}

function download() {
  if (ui.playing) return;
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "sketch.png";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, "image/png");
}

undoBtn.addEventListener("click", undo);
redoBtn.addEventListener("click", redo);
clearBtn.addEventListener("click", clear);
playBtn.addEventListener("click", play);
downloadBtn.addEventListener("click", download);

// Escape gives up the shape being drawn. Ctrl+Z and Ctrl+Y are undo and redo.
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && draft) {
    draft = null;
    refresh();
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

// Radio buttons: the choice is for the next shape.
for (const name of ["tool", "color", "width"]) {
  document.querySelectorAll<HTMLInputElement>(`input[name="${name}"]`).forEach((r) => {
    r.addEventListener("change", () => {
      if (!r.checked) return;
      if (name === "tool") ui.tool = r.value as Tool;
      else if (name === "color") ui.color = r.value;
      else ui.width = Number(r.value);
    });
  });
}

// Browsers can restore radio choices after a reload, so read what is checked.
ui.tool = checkedValue("tool") as Tool;
ui.color = checkedValue("color");
ui.width = Number(checkedValue("width"));

refresh();
