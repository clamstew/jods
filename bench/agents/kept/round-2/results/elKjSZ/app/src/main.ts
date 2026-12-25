import { store } from "jods";
import { history } from "jods/history";

type Tool = "Pen" | "Line" | "Rectangle";
type Pt = { x: number; y: number };
type Shape = { tool: Tool; color: string; width: number; points: Pt[] };

const W = 600;
const H = 400;

// What is on the paper. Every write here is one undo step.
const sketch = store({ shapes: [] as Shape[] });
// Choices and play state. Not part of undo.
const ui = store({
  tool: "Pen" as Tool,
  color: "#000000",
  width: 2,
  playing: false,
});
const hist = history(sketch);

// The shape being drawn right now. It is not in the store until the button is released.
let draft: Shape | null = null;
// Frozen copy of the sketch while it plays, and how many of its shapes are shown.
let playShapes: Shape[] = [];
let playCount = 0;
let playTimer: number | undefined;

// ---------- drawing ----------

function drawShape(ctx: CanvasRenderingContext2D, s: Shape): void {
  ctx.strokeStyle = s.color;
  ctx.fillStyle = s.color;
  ctx.lineWidth = s.width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const a = s.points[0];
  const b = s.points[1] ?? a;
  if (s.tool === "Pen") {
    if (s.points.length === 1) {
      ctx.beginPath();
      ctx.arc(a.x, a.y, s.width / 2, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    for (const p of s.points.slice(1)) ctx.lineTo(p.x, p.y);
    ctx.stroke();
  } else if (s.tool === "Line") {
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

function visibleShapes(): Shape[] {
  return draft ? [...sketch.shapes, draft] : [...sketch.shapes];
}

function redraw(): void {
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);
  const list = ui.playing ? playShapes.slice(0, playCount) : visibleShapes();
  for (const s of list) drawShape(ctx, s);
}

function copyShape(s: Shape): Shape {
  return {
    tool: s.tool,
    color: s.color,
    width: s.width,
    points: s.points.map((p) => ({ x: p.x, y: p.y })),
  };
}

// ---------- drawing actions ----------

function toPaper(e: PointerEvent): Pt {
  const r = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - r.left) * (W / r.width),
    y: (e.clientY - r.top) * (H / r.height),
  };
}

function finish(): void {
  if (!draft) return;
  const s = draft;
  draft = null;
  sketch.shapes.push(s);
  hist.flush();
  syncControls();
  redraw();
}

function undo(): void {
  if (ui.playing || !hist.canUndo) return;
  hist.undo();
  syncControls();
  redraw();
}

function redo(): void {
  if (ui.playing || !hist.canRedo) return;
  hist.redo();
  syncControls();
  redraw();
}

function clear(): void {
  if (ui.playing || sketch.shapes.length === 0) return;
  sketch.shapes = [];
  hist.flush();
  syncControls();
  redraw();
}

function stopPlay(): void {
  if (playTimer !== undefined) clearInterval(playTimer);
  playTimer = undefined;
  playShapes = [];
  playCount = 0;
  ui.playing = false;
  syncControls();
  redraw();
}

function play(): void {
  if (draft) finish();
  if (ui.playing || sketch.shapes.length === 0) return;
  playShapes = sketch.shapes.map(copyShape);
  playCount = 0;
  ui.playing = true;
  syncControls();
  redraw();
  playTimer = window.setInterval(() => {
    playCount++;
    if (playCount >= playShapes.length) {
      stopPlay();
    } else {
      redraw();
    }
  }, 1000);
}

function download(): void {
  if (ui.playing) return;
  const out = document.createElement("canvas");
  out.width = W;
  out.height = H;
  const octx = out.getContext("2d");
  if (!octx) return;
  octx.fillStyle = "#ffffff";
  octx.fillRect(0, 0, W, H);
  for (const s of visibleShapes()) drawShape(octx, s);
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

// ---------- DOM ----------

const app = document.querySelector<HTMLDivElement>("#app")!;

const title = document.createElement("h1");
title.textContent = "Sketch pad";

const canvas = document.createElement("canvas");
canvas.width = W;
canvas.height = H;
canvas.className = "paper";
canvas.setAttribute("role", "img");
canvas.setAttribute("aria-label", "Sketch");
const ctx = canvas.getContext("2d")!;

const radios: { el: HTMLInputElement; on: () => boolean }[] = [];

function radio(
  group: string,
  label: string,
  pick: () => void,
  isOn: () => boolean,
): HTMLLabelElement {
  const input = document.createElement("input");
  input.type = "radio";
  input.name = group;
  input.addEventListener("change", () => {
    if (input.checked) {
      pick();
      syncControls();
      redraw();
    }
  });
  radios.push({ el: input, on: isOn });
  const lab = document.createElement("label");
  lab.append(input, document.createTextNode(label));
  return lab;
}

function row(name: string, items: HTMLElement[]): HTMLDivElement {
  const div = document.createElement("div");
  div.className = "bar";
  const caption = document.createElement("span");
  caption.textContent = name;
  div.append(caption, ...items);
  return div;
}

function button(label: string, onClick: () => void): HTMLButtonElement {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = label;
  b.addEventListener("click", onClick);
  return b;
}

const toolRadios = (["Pen", "Line", "Rectangle"] as Tool[]).map((t) =>
  radio(
    "tool",
    t,
    () => (ui.tool = t),
    () => ui.tool === t,
  ),
);

const colorRadios = ([
  ["Black", "#000000"],
  ["Red", "#ff0000"],
  ["Blue", "#0000ff"],
] as const).map(([label, value]) =>
  radio(
    "color",
    label,
    () => (ui.color = value),
    () => ui.color === value,
  ),
);

const widthRadios = ([
  ["Thin", 2],
  ["Thick", 12],
] as const).map(([label, value]) =>
  radio(
    "width",
    label,
    () => (ui.width = value),
    () => ui.width === value,
  ),
);

const undoBtn = button("Undo", undo);
const redoBtn = button("Redo", redo);
const clearBtn = button("Clear", clear);
const playBtn = button("Play", play);
const downloadBtn = button("Download", download);

app.replaceChildren(
  title,
  row("Tool", toolRadios),
  row("Color", colorRadios),
  row("Width", widthRadios),
  row("Actions", [undoBtn, redoBtn, clearBtn, playBtn, downloadBtn]),
  canvas,
);

function syncControls(): void {
  const busy = ui.playing;
  undoBtn.disabled = busy || !hist.canUndo;
  redoBtn.disabled = busy || !hist.canRedo;
  clearBtn.disabled = busy;
  playBtn.disabled = busy;
  downloadBtn.disabled = busy;
  for (const r of radios) r.el.checked = r.on();
}

// ---------- pointer input ----------

canvas.addEventListener("pointerdown", (e) => {
  if (e.button !== 0 || ui.playing || draft) return;
  e.preventDefault();
  const p = toPaper(e);
  draft = {
    tool: ui.tool,
    color: ui.color,
    width: ui.width,
    points: ui.tool === "Pen" ? [p] : [p, { x: p.x, y: p.y }],
  };
  redraw();
});

// Listen on the window, so drawing goes on when the mouse leaves the paper.
window.addEventListener("pointermove", (e) => {
  if (!draft) return;
  // Button is no longer down (released outside the browser): end the drawing.
  if ((e.buttons & 1) === 0) {
    finish();
    return;
  }
  const p = toPaper(e);
  if (draft.tool === "Pen") {
    const last = draft.points[draft.points.length - 1];
    if (last.x !== p.x || last.y !== p.y) draft.points.push(p);
  } else {
    draft.points[1] = p;
  }
  redraw();
});

window.addEventListener("pointerup", (e) => {
  if (draft && e.button === 0) finish();
});

window.addEventListener("pointercancel", () => {
  finish();
});

// ---------- keyboard ----------

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (draft) {
      draft = null;
      redraw();
    }
    return;
  }
  if (!(e.ctrlKey || e.metaKey)) return;
  const k = e.key.toLowerCase();
  if (k === "z" && !e.shiftKey) {
    e.preventDefault();
    undo();
  } else if (k === "y" || (k === "z" && e.shiftKey)) {
    e.preventDefault();
    redo();
  }
});

// ---------- start ----------

sketch.subscribe(() => {
  syncControls();
  redraw();
});
ui.subscribe(() => {
  syncControls();
  redraw();
});
