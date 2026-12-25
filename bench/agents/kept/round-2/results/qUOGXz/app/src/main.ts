import { store, onUpdate } from "jods";

type Tool = "pen" | "line" | "rect";
type Pt = { x: number; y: number };
type Shape = { tool: Tool; color: string; width: number; points: Pt[] };

const W = 600;
const H = 400;

const app = document.querySelector<HTMLDivElement>("#app")!;
app.innerHTML = `
<h1>Sketch pad</h1>
<div class="bar">
  <label><input type="radio" name="tool" value="pen" checked />Pen</label>
  <label><input type="radio" name="tool" value="line" />Line</label>
  <label><input type="radio" name="tool" value="rect" />Rectangle</label>
</div>
<div class="bar">
  <label><input type="radio" name="color" value="#000000" checked />Black</label>
  <label><input type="radio" name="color" value="#ff0000" />Red</label>
  <label><input type="radio" name="color" value="#0000ff" />Blue</label>
</div>
<div class="bar">
  <label><input type="radio" name="width" value="2" checked />Thin</label>
  <label><input type="radio" name="width" value="12" />Thick</label>
</div>
<div class="bar">
  <button id="undo">Undo</button>
  <button id="redo">Redo</button>
  <button id="clear">Clear</button>
  <button id="play">Play</button>
  <button id="download">Download</button>
</div>
<canvas role="img" aria-label="Sketch" width="${W}" height="${H}"></canvas>
`;

const canvas = app.querySelector<HTMLCanvasElement>("canvas")!;
const ctx = canvas.getContext("2d")!;
const undoBtn = app.querySelector<HTMLButtonElement>("#undo")!;
const redoBtn = app.querySelector<HTMLButtonElement>("#redo")!;
const clearBtn = app.querySelector<HTMLButtonElement>("#clear")!;
const playBtn = app.querySelector<HTMLButtonElement>("#play")!;
const downloadBtn = app.querySelector<HTMLButtonElement>("#download")!;

// All app state lives in one jods store. `shown` is null when the sketch is
// not playing; while it plays it is how many shapes are visible.
const s = store({
  shapes: [] as Shape[],
  past: [] as Shape[][],
  future: [] as Shape[][],
  tool: "pen" as Tool,
  color: "#000000",
  width: 2,
  shown: null as number | null,
});

// The stroke or shape being drawn right now. It is on the paper, but not in
// the store until the button is released.
let drawing: Shape | null = null;

function busy(): boolean {
  return s.shown !== null;
}

function inside(p: Pt): boolean {
  return p.x >= 0 && p.x <= W && p.y >= 0 && p.y <= H;
}

function clamp(p: Pt): Pt {
  return { x: Math.min(Math.max(p.x, 0), W), y: Math.min(Math.max(p.y, 0), H) };
}

// Mouse position in paper coordinates (600 x 400), also when the page is scrolled.
function pos(e: MouseEvent): Pt {
  const r = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - r.left) * canvas.width) / r.width,
    y: ((e.clientY - r.top) * canvas.height) / r.height,
  };
}

function drawShape(sh: Shape) {
  ctx.fillStyle = sh.color;
  ctx.strokeStyle = sh.color;
  ctx.lineWidth = sh.width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const first = sh.points[0];
  const second = sh.points[1];
  if (sh.tool === "pen") {
    // A single point is a dot.
    ctx.beginPath();
    ctx.arc(first.x, first.y, sh.width / 2, 0, Math.PI * 2);
    ctx.fill();
    if (sh.points.length > 1) {
      ctx.beginPath();
      ctx.moveTo(first.x, first.y);
      for (const p of sh.points) ctx.lineTo(p.x, p.y);
      ctx.stroke();
    }
  } else if (second) {
    if (sh.tool === "line") {
      ctx.beginPath();
      ctx.moveTo(first.x, first.y);
      ctx.lineTo(second.x, second.y);
      ctx.stroke();
    } else {
      ctx.strokeRect(
        Math.min(first.x, second.x),
        Math.min(first.y, second.y),
        Math.abs(second.x - first.x),
        Math.abs(second.y - first.y),
      );
    }
  }
}

// Redraws the whole paper: white background, the shapes, and the one in progress.
function paint() {
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);
  const visible = s.shown === null ? s.shapes : s.shapes.slice(0, s.shown);
  for (const sh of visible) drawShape(sh);
  if (drawing) drawShape(drawing);
}

// Keeps the controls in step with the store and repaints.
function render() {
  const b = busy();
  undoBtn.disabled = b || s.past.length === 0;
  redoBtn.disabled = b || s.future.length === 0;
  clearBtn.disabled = b;
  playBtn.disabled = b;
  downloadBtn.disabled = b;
  for (const r of app.querySelectorAll<HTMLInputElement>('input[type="radio"]')) {
    const value = r.name === "tool" ? s.tool : r.name === "color" ? s.color : String(s.width);
    r.checked = r.value === value;
  }
  paint();
}

onUpdate(s, render);

// Writes a new sketch and makes it the one undo step.
function commit(shapes: Shape[]) {
  s.setState({ past: [...s.past, s.shapes], shapes, future: [] });
}

function undo() {
  if (busy() || drawing || s.past.length === 0) return;
  const previous = s.past[s.past.length - 1];
  s.setState({
    shapes: previous,
    past: s.past.slice(0, -1),
    future: [...s.future, s.shapes],
  });
}

function redo() {
  if (busy() || drawing || s.future.length === 0) return;
  const next = s.future[s.future.length - 1];
  s.setState({
    shapes: next,
    future: s.future.slice(0, -1),
    past: [...s.past, s.shapes],
  });
}

function clear() {
  if (busy() || drawing || s.shapes.length === 0) return;
  commit([]);
}

// Shows the sketch one shape per second, then the whole sketch again.
function play() {
  if (busy() || drawing || s.shapes.length === 0) return;
  const total = s.shapes.length;
  const reveal = (n: number) => {
    if (n >= total) {
      s.shown = null;
      return;
    }
    s.shown = n;
    window.setTimeout(() => reveal(n + 1), 1000);
  };
  reveal(0);
}

function download() {
  if (busy()) return;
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
}

function finish() {
  const d = drawing;
  if (!d) return;
  drawing = null;
  const [a, b] = d.points;
  const empty = d.tool !== "pen" && a.x === b.x && a.y === b.y;
  if (empty) {
    paint();
    return;
  }
  commit([...s.shapes, d]);
}

// Adds a point of the stroke, or moves the end of a line or rectangle.
function track(p: Pt) {
  if (!drawing) return;
  if (drawing.tool === "pen") {
    // Outside the paper the pen waits; the next point inside is joined to the last one.
    if (inside(p)) drawing.points.push(p);
  } else {
    drawing.points[1] = clamp(p);
  }
}

canvas.addEventListener("pointerdown", (e) => {
  if (e.button !== 0 || busy() || drawing) return;
  e.preventDefault();
  const raw = pos(e);
  const tool = s.tool;
  if (tool === "pen" && !inside(raw)) return;
  const p = clamp(raw);
  drawing = {
    tool,
    color: s.color,
    width: s.width,
    points: tool === "pen" ? [p] : [p, p],
  };
  paint();
});

window.addEventListener("pointermove", (e) => {
  if (!drawing) return;
  // The button was released somewhere the browser did not tell us about.
  if ((e.buttons & 1) === 0) {
    finish();
    return;
  }
  const events = e.getCoalescedEvents?.() ?? [];
  for (const ev of events.length > 0 ? events : [e]) track(pos(ev));
  paint();
});

window.addEventListener("pointerup", (e) => {
  if (!drawing || e.button !== 0) return;
  track(pos(e));
  finish();
});

window.addEventListener("pointercancel", () => finish());

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (drawing) {
      drawing = null;
      paint();
    }
    return;
  }
  if (e.ctrlKey || e.metaKey) {
    const key = e.key.toLowerCase();
    if (key === "z") {
      e.preventDefault();
      undo();
    } else if (key === "y") {
      e.preventDefault();
      redo();
    }
  }
});

app.addEventListener("change", (e) => {
  const t = e.target as HTMLInputElement;
  if (t.name === "tool") s.tool = t.value as Tool;
  else if (t.name === "color") s.color = t.value;
  else if (t.name === "width") s.width = Number(t.value);
});

undoBtn.addEventListener("click", undo);
redoBtn.addEventListener("click", redo);
clearBtn.addEventListener("click", clear);
playBtn.addEventListener("click", play);
downloadBtn.addEventListener("click", download);
