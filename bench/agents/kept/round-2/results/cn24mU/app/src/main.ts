import { store } from "jods";
import { history } from "jods/history";

type Kind = "pen" | "line" | "rect";

interface Pt {
  x: number;
  y: number;
}

// One drawn thing. A dot is a pen shape with one point; a line and a rectangle have two.
interface Shape {
  kind: Kind;
  color: string;
  width: number;
  points: Pt[];
}

const W = 600;
const H = 400;

// The sketch. Every write here is one undo step.
const doc = store({ items: [] as Shape[] });
const hist = history(doc, { maxEntries: 1000 });

// Choices for what is drawn next. A shape keeps the choices it was started with.
let tool: Kind = "pen";
let color = "#000000";
let width = 2;

// The shape being drawn right now. It is not in doc until the mouse is released.
let drag: Shape | null = null;

// Play: the shapes shown so far, while the customer watches.
let playing = false;
let playItems: Shape[] = [];
let playShown = 0;

function busy(): boolean {
  return drag !== null || playing;
}

// ---- Drawing -------------------------------------------------------------

function drawShape(c: CanvasRenderingContext2D, s: Shape): void {
  c.strokeStyle = s.color;
  c.fillStyle = s.color;
  c.lineWidth = s.width;
  c.lineCap = "round";
  c.lineJoin = "round";
  const p = s.points;

  if (s.kind === "pen" && p.length === 1) {
    c.beginPath();
    c.arc(p[0].x, p[0].y, s.width / 2, 0, Math.PI * 2);
    c.fill();
    return;
  }

  c.beginPath();
  if (s.kind === "rect") {
    const a = p[0];
    const b = p[p.length - 1];
    c.rect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y));
  } else {
    c.moveTo(p[0].x, p[0].y);
    for (let i = 1; i < p.length; i++) c.lineTo(p[i].x, p[i].y);
  }
  c.stroke();
}

function paint(c: CanvasRenderingContext2D, list: Shape[]): void {
  c.fillStyle = "#ffffff";
  c.fillRect(0, 0, W, H);
  for (const s of list) drawShape(c, s);
}

const canvas = document.createElement("canvas");
canvas.id = "paper";
canvas.width = W;
canvas.height = H;
canvas.setAttribute("role", "img");
canvas.setAttribute("aria-label", "Sketch");
const ctx = canvas.getContext("2d")!;

function draw(): void {
  const list = playing ? playItems.slice(0, playShown) : [...doc.items];
  if (drag) list.push(drag);
  paint(ctx, list);
}

// ---- Mouse ---------------------------------------------------------------

function toPaper(e: PointerEvent): Pt {
  const r = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - r.left) * (W / r.width),
    y: (e.clientY - r.top) * (H / r.height),
  };
}

// Add the mouse positions of this event to the shape being drawn.
function extend(d: Shape, e: PointerEvent): void {
  const events = [...e.getCoalescedEvents(), e];
  for (const ev of events) {
    const p = toPaper(ev);
    if (d.kind === "pen") {
      const last = d.points[d.points.length - 1];
      if (p.x !== last.x || p.y !== last.y) d.points.push(p);
    } else {
      d.points[1] = p;
    }
  }
}

function listen(): void {
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onCancel);
}

function stopListening(): void {
  window.removeEventListener("pointermove", onMove);
  window.removeEventListener("pointerup", onUp);
  window.removeEventListener("pointercancel", onCancel);
}

// Ends the drawing: a released shape goes into the sketch, as one step.
function finish(): void {
  const d = drag;
  if (!d) return;
  drag = null;
  stopListening();
  const a = d.points[0];
  const b = d.points[d.points.length - 1];
  // A pen dot is kept. A line or rectangle with no length is not.
  if (d.kind === "pen" || a.x !== b.x || a.y !== b.y) {
    doc.items = [...doc.items, d];
  }
  refresh();
}

// Gives up the shape being drawn. It is gone.
function cancelDrag(): void {
  if (!drag) return;
  drag = null;
  stopListening();
  refresh();
}

function onMove(e: PointerEvent): void {
  const d = drag;
  if (!d) return;
  extend(d, e);
  draw();
}

function onUp(e: PointerEvent): void {
  if (e.button !== 0) return;
  const d = drag;
  if (!d) return;
  extend(d, e);
  finish();
}

function onCancel(): void {
  finish();
}

canvas.addEventListener("pointerdown", (e) => {
  if (e.button !== 0 || busy()) return;
  e.preventDefault();
  const p = toPaper(e);
  drag = {
    kind: tool,
    color,
    width,
    points: tool === "pen" ? [p] : [p, { ...p }],
  };
  listen();
  refresh();
});

// ---- Undo, redo, clear, play, download -----------------------------------

function undo(): void {
  if (busy() || !hist.canUndo) return;
  hist.undo();
  refresh();
}

function redo(): void {
  if (busy() || !hist.canRedo) return;
  hist.redo();
  refresh();
}

function clear(): void {
  if (busy() || doc.items.length === 0) return;
  doc.items = [];
  refresh();
}

function play(): void {
  if (busy() || doc.items.length === 0) return;
  playItems = [...doc.items];
  playShown = 0;
  playing = true;
  refresh();
  window.setTimeout(step, 1000);
}

function step(): void {
  playShown += 1;
  if (playShown < playItems.length) {
    draw();
    window.setTimeout(step, 1000);
  } else {
    // All shown: the sketch is as before.
    playing = false;
    playItems = [];
    refresh();
  }
}

function download(): void {
  if (busy()) return;
  const out = document.createElement("canvas");
  out.width = W;
  out.height = H;
  paint(out.getContext("2d")!, [...doc.items]);
  out.toBlob((blob) => {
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
}

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    cancelDrag();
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

// ---- Page ----------------------------------------------------------------

function radios(name: string, options: [string, string][], checked: string, onPick: (value: string) => void): HTMLFieldSetElement {
  const fs = document.createElement("fieldset");
  for (const [value, label] of options) {
    const input = document.createElement("input");
    input.type = "radio";
    input.name = name;
    input.value = value;
    input.checked = value === checked;
    input.addEventListener("change", () => {
      if (input.checked) onPick(value);
    });
    const lab = document.createElement("label");
    lab.append(input, document.createTextNode(label));
    fs.append(lab);
  }
  return fs;
}

function button(text: string, onClick: () => void): HTMLButtonElement {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = text;
  b.addEventListener("click", onClick);
  return b;
}

const undoBtn = button("Undo", undo);
const redoBtn = button("Redo", redo);
const clearBtn = button("Clear", clear);
const playBtn = button("Play", play);
const downloadBtn = button("Download", download);

function refresh(): void {
  const b = busy();
  undoBtn.disabled = b || !hist.canUndo;
  redoBtn.disabled = b || !hist.canRedo;
  clearBtn.disabled = b || doc.items.length === 0;
  playBtn.disabled = b || doc.items.length === 0;
  downloadBtn.disabled = b;
  draw();
}

const toolBar = radios(
  "tool",
  [["pen", "Pen"], ["line", "Line"], ["rect", "Rectangle"]],
  tool,
  (v) => { tool = v as Kind; },
);
const colorBar = radios(
  "color",
  [["#000000", "Black"], ["#ff0000", "Red"], ["#0000ff", "Blue"]],
  color,
  (v) => { color = v; },
);
const widthBar = radios(
  "width",
  [["2", "Thin"], ["12", "Thick"]],
  String(width),
  (v) => { width = Number(v); },
);

const app = document.querySelector<HTMLDivElement>("#app")!;
const tools = document.createElement("div");
tools.className = "bar";
tools.append(toolBar, colorBar, widthBar);
const actions = document.createElement("div");
actions.className = "bar";
actions.append(undoBtn, redoBtn, clearBtn, playBtn, downloadBtn);
app.append(tools, actions, canvas);

refresh();
