import { store } from "jods";

type Tool = "pen" | "line" | "rect";
type Point = { x: number; y: number };
type Shape = { tool: Tool; color: string; width: number; points: Point[] };
// What Undo takes back, and what Redo brings again.
type Action = { type: "add"; shape: Shape } | { type: "clear"; shapes: Shape[] };

const PAPER_W = 600;
const PAPER_H = 400;

// The drawing itself: what is on the paper, and the steps to undo and redo it.
const sketch = store({
  shapes: [] as Shape[],
  undos: [] as Action[],
  redos: [] as Action[],
});

// The state of the controls and of the current action.
const ui = store({
  tool: "pen" as Tool,
  color: "#000000",
  width: 2,
  current: null as Shape | null, // the shape being drawn with the mouse button down
  playing: false,
  playCount: null as number | null, // while playing: how many shapes are shown; null shows all
});

const canvas = document.querySelector<HTMLCanvasElement>('canvas[role="img"]')!;
const ctx = canvas.getContext("2d")!;
const undoBtn = document.querySelector<HTMLButtonElement>("#undo")!;
const redoBtn = document.querySelector<HTMLButtonElement>("#redo")!;
const clearBtn = document.querySelector<HTMLButtonElement>("#clear")!;
const playBtn = document.querySelector<HTMLButtonElement>("#play")!;
const downloadBtn = document.querySelector<HTMLButtonElement>("#download")!;

function radios(name: string): HTMLInputElement[] {
  return Array.from(document.querySelectorAll<HTMLInputElement>(`input[name="${name}"]`));
}

function busy(): boolean {
  return ui.playing || ui.current !== null;
}

// ---- Drawing ----

function drawShape(s: Shape): void {
  ctx.strokeStyle = s.color;
  ctx.fillStyle = s.color;
  ctx.lineWidth = s.width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  const first = s.points[0];
  const last = s.points[s.points.length - 1];

  // Nothing moved: a dot.
  if (s.points.every(p => p.x === first.x && p.y === first.y)) {
    ctx.beginPath();
    ctx.arc(first.x, first.y, s.width / 2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  ctx.beginPath();
  if (s.tool === "pen") {
    ctx.moveTo(first.x, first.y);
    for (const p of s.points) ctx.lineTo(p.x, p.y);
    ctx.stroke();
  } else if (s.tool === "line") {
    ctx.moveTo(first.x, first.y);
    ctx.lineTo(last.x, last.y);
    ctx.stroke();
  } else {
    ctx.strokeRect(
      Math.min(first.x, last.x),
      Math.min(first.y, last.y),
      Math.abs(last.x - first.x),
      Math.abs(last.y - first.y),
    );
  }
}

function redraw(): void {
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, PAPER_W, PAPER_H);
  const count = ui.playCount ?? sketch.shapes.length;
  for (const s of sketch.shapes.slice(0, count)) drawShape(s);
  if (ui.current) drawShape(ui.current);
}

function syncControls(): void {
  const isBusy = busy();
  undoBtn.disabled = isBusy || sketch.undos.length === 0;
  redoBtn.disabled = isBusy || sketch.redos.length === 0;
  clearBtn.disabled = isBusy;
  playBtn.disabled = isBusy;
  downloadBtn.disabled = ui.playing;
  for (const r of radios("tool")) r.checked = r.value === ui.tool;
  for (const r of radios("color")) r.checked = r.value === ui.color;
  for (const r of radios("width")) r.checked = Number(r.value) === ui.width;
}

function render(): void {
  redraw();
  syncControls();
}

// ---- Changes to the sketch ----

function commit(shape: Shape): void {
  sketch.shapes = [...sketch.shapes, shape];
  sketch.undos = [...sketch.undos, { type: "add", shape }];
  sketch.redos = [];
}

function undo(): void {
  if (busy()) return;
  const action = sketch.undos.at(-1);
  if (!action) return;
  sketch.undos = sketch.undos.slice(0, -1);
  sketch.shapes = action.type === "add" ? sketch.shapes.slice(0, -1) : action.shapes;
  sketch.redos = [...sketch.redos, action];
}

function redo(): void {
  if (busy()) return;
  const action = sketch.redos.at(-1);
  if (!action) return;
  sketch.redos = sketch.redos.slice(0, -1);
  sketch.shapes = action.type === "add" ? [...sketch.shapes, action.shape] : [];
  sketch.undos = [...sketch.undos, action];
}

function clear(): void {
  if (busy() || sketch.shapes.length === 0) return;
  const action: Action = { type: "clear", shapes: sketch.shapes };
  sketch.shapes = [];
  sketch.undos = [...sketch.undos, action];
  sketch.redos = [];
}

function play(): void {
  if (busy() || sketch.shapes.length === 0) return;
  const total = sketch.shapes.length;
  ui.playing = true;
  ui.playCount = 0;
  let step = 0;
  const timer = setInterval(() => {
    step++;
    if (step >= total) {
      clearInterval(timer);
      ui.playCount = null;
      ui.playing = false;
    } else {
      ui.playCount = step;
    }
  }, 1000);
}

function download(): void {
  if (ui.playing) return;
  canvas.toBlob(blob => {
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

// ---- Mouse ----

// Position on the paper, also when the page is scrolled.
function toPaper(e: MouseEvent): Point {
  const r = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - r.left) * (canvas.width / r.width),
    y: (e.clientY - r.top) * (canvas.height / r.height),
  };
}

function withPoint(cur: Shape, p: Point): Shape {
  const points = cur.tool === "pen" ? [...cur.points, p] : [cur.points[0], p];
  return { tool: cur.tool, color: cur.color, width: cur.width, points };
}

canvas.addEventListener("mousedown", e => {
  if (e.button !== 0 || busy()) return;
  e.preventDefault();
  const p = toPaper(e);
  ui.current = { tool: ui.tool, color: ui.color, width: ui.width, points: [p, p] };
});

// Listening on the window keeps drawing going when the mouse leaves the paper.
window.addEventListener("mousemove", e => {
  const cur = ui.current;
  if (!cur) return;
  if ((e.buttons & 1) === 0) {
    // The button was released where no mouseup reached us.
    endStroke(e);
    return;
  }
  ui.current = withPoint(cur, toPaper(e));
});

window.addEventListener("mouseup", e => {
  if (e.button !== 0) return;
  endStroke(e);
});

function endStroke(e: MouseEvent): void {
  const cur = ui.current;
  if (!cur) return;
  const shape = withPoint(cur, toPaper(e));
  ui.current = null;
  commit(shape);
}

// ---- Keys ----

window.addEventListener("keydown", e => {
  if (e.key === "Escape") {
    ui.current = null; // gives up what is being drawn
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

// ---- Wiring ----

for (const r of radios("tool")) {
  r.addEventListener("change", () => (ui.tool = r.value as Tool));
}
for (const r of radios("color")) {
  r.addEventListener("change", () => (ui.color = r.value));
}
for (const r of radios("width")) {
  r.addEventListener("change", () => (ui.width = Number(r.value)));
}

undoBtn.addEventListener("click", undo);
redoBtn.addEventListener("click", redo);
clearBtn.addEventListener("click", clear);
playBtn.addEventListener("click", play);
downloadBtn.addEventListener("click", download);

sketch.subscribe(render);
ui.subscribe(render);
