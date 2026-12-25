import { store } from "jods";
import { batch } from "jods/batch";
import { history } from "jods/history";

type Tool = "pen" | "line" | "rect";
type Pt = { x: number; y: number };
type Stroke = { tool: Tool; color: string; width: number; points: Pt[] };

const W = 600;
const H = 400;

// What is on the paper. Only this is saved in undo history.
const sketch = store({ strokes: [] as Stroke[] });
const hist = history(sketch, { maxEntries: 1000 });

// Choices and transient state: not in the store, so they make no undo steps.
let tool: Tool = "pen";
let color = "#000000";
let width = 2;
let current: Stroke | null = null; // the stroke being drawn, not yet on the paper
let pointerId: number | null = null;
let playing = false;
let shown = 0; // how many strokes are visible during Play

document.querySelector<HTMLDivElement>("#app")!.innerHTML = `
  <h1>Sketch pad</h1>
  <div class="toolbar">
    <fieldset>
      <legend>Tool</legend>
      <label><input type="radio" name="tool" value="pen" checked /> Pen</label>
      <label><input type="radio" name="tool" value="line" /> Line</label>
      <label><input type="radio" name="tool" value="rect" /> Rectangle</label>
    </fieldset>
    <fieldset>
      <legend>Color</legend>
      <label><input type="radio" name="color" value="#000000" checked /> Black</label>
      <label><input type="radio" name="color" value="#ff0000" /> Red</label>
      <label><input type="radio" name="color" value="#0000ff" /> Blue</label>
    </fieldset>
    <fieldset>
      <legend>Width</legend>
      <label><input type="radio" name="width" value="2" checked /> Thin</label>
      <label><input type="radio" name="width" value="12" /> Thick</label>
    </fieldset>
  </div>
  <div class="buttons">
    <button id="undo" type="button">Undo</button>
    <button id="redo" type="button">Redo</button>
    <button id="clear" type="button">Clear</button>
    <button id="play" type="button">Play</button>
    <button id="download" type="button">Download</button>
  </div>
  <div class="paper-wrap">
    <canvas id="paper" role="img" aria-label="Sketch" width="${W}" height="${H}"></canvas>
  </div>
`;

const paper = document.querySelector<HTMLCanvasElement>("#paper")!;
const ctx = paper.getContext("2d")!;
const undoBtn = document.querySelector<HTMLButtonElement>("#undo")!;
const redoBtn = document.querySelector<HTMLButtonElement>("#redo")!;
const clearBtn = document.querySelector<HTMLButtonElement>("#clear")!;
const playBtn = document.querySelector<HTMLButtonElement>("#play")!;
const downloadBtn = document.querySelector<HTMLButtonElement>("#download")!;

function drawStroke(s: Stroke) {
  const p = s.points;
  ctx.strokeStyle = s.color;
  ctx.fillStyle = s.color;
  ctx.lineWidth = s.width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (s.tool === "pen") {
    // A dot for a click; a polyline through every point, so fast moves have no gaps.
    ctx.beginPath();
    ctx.arc(p[0].x, p[0].y, s.width / 2, 0, Math.PI * 2);
    ctx.fill();
    if (p.length > 1) {
      ctx.beginPath();
      ctx.moveTo(p[0].x, p[0].y);
      for (const q of p.slice(1)) ctx.lineTo(q.x, q.y);
      ctx.stroke();
    }
  } else if (s.tool === "line") {
    ctx.beginPath();
    ctx.moveTo(p[0].x, p[0].y);
    ctx.lineTo(p[1].x, p[1].y);
    ctx.stroke();
  } else {
    ctx.lineJoin = "miter";
    const x = Math.min(p[0].x, p[1].x);
    const y = Math.min(p[0].y, p[1].y);
    ctx.strokeRect(x, y, Math.abs(p[1].x - p[0].x), Math.abs(p[1].y - p[0].y));
  }
}

function render() {
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);
  const list = playing ? sketch.strokes.slice(0, shown) : sketch.strokes;
  for (const s of list) drawStroke(s);
  if (!playing && current) drawStroke(current);

  undoBtn.disabled = playing || !hist.canUndo;
  redoBtn.disabled = playing || !hist.canRedo;
  clearBtn.disabled = playing;
  playBtn.disabled = playing;
  downloadBtn.disabled = playing;
}

function pointOf(e: PointerEvent): Pt {
  const r = paper.getBoundingClientRect();
  return {
    x: (e.clientX - r.left) * (W / r.width),
    y: (e.clientY - r.top) * (H / r.height),
  };
}

// Put the finished stroke on the paper: one write, so one undo step.
function finish() {
  const s = current;
  current = null;
  pointerId = null;
  if (!s) {
    render();
    return;
  }
  // A line or rectangle with no movement would be invisible: leave it out.
  if (s.tool !== "pen" && s.points[0].x === s.points[1].x && s.points[0].y === s.points[1].y) {
    render();
    return;
  }
  batch(sketch, () => {
    sketch.strokes.push(s);
  });
  render();
}

paper.addEventListener("pointerdown", (e) => {
  if (playing || current || e.button !== 0) return;
  e.preventDefault();
  const p = pointOf(e);
  current = {
    tool,
    color,
    width,
    points: tool === "pen" ? [p] : [{ x: p.x, y: p.y }, { x: p.x, y: p.y }],
  };
  pointerId = e.pointerId;
  paper.setPointerCapture(e.pointerId);
  render();
});

window.addEventListener("pointermove", (e) => {
  if (!current || e.pointerId !== pointerId) return;
  // Button no longer down (released where we could not see it): end the drawing.
  if ((e.buttons & 1) === 0) {
    finish();
    return;
  }
  if (current.tool === "pen") {
    const events = e.getCoalescedEvents?.() ?? [e];
    for (const ev of events) current.points.push(pointOf(ev));
  } else {
    current.points[1] = pointOf(e);
  }
  render();
});

window.addEventListener("pointerup", (e) => {
  if (e.pointerId === pointerId) finish();
});

window.addEventListener("pointercancel", (e) => {
  if (e.pointerId === pointerId) finish();
});

function undo() {
  if (playing || current || !hist.canUndo) return;
  hist.undo();
  render();
}

function redo() {
  if (playing || current || !hist.canRedo) return;
  hist.redo();
  render();
}

function clear() {
  if (playing || current || sketch.strokes.length === 0) return;
  batch(sketch, () => {
    sketch.strokes = [];
  });
  render();
}

function play() {
  if (playing || current) return;
  const total = sketch.strokes.length;
  if (total === 0) return;
  playing = true;
  shown = 0;
  render();
  // Strokes come back one per second: the first after one second.
  const step = (n: number) => {
    shown = n;
    if (n >= total) playing = false;
    render();
    if (n < total) setTimeout(() => step(n + 1), 1000);
  };
  setTimeout(() => step(1), 1000);
}

function download() {
  if (playing || current) return;
  render();
  const a = document.createElement("a");
  a.href = paper.toDataURL("image/png");
  a.download = "sketch.png";
  a.click();
}

undoBtn.addEventListener("click", undo);
redoBtn.addEventListener("click", redo);
clearBtn.addEventListener("click", clear);
playBtn.addEventListener("click", play);
downloadBtn.addEventListener("click", download);

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (current) {
      current = null;
      pointerId = null;
      render();
    }
    return;
  }
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
  const key = e.key.toLowerCase();
  if (key === "z" && !e.shiftKey) {
    e.preventDefault();
    undo();
  } else if (key === "y") {
    e.preventDefault();
    redo();
  }
});

function bindRadios(name: string, onChange: (value: string) => void) {
  document.querySelectorAll<HTMLInputElement>(`input[name="${name}"]`).forEach((r) => {
    r.addEventListener("change", () => {
      if (r.checked) onChange(r.value);
    });
  });
}

bindRadios("tool", (v) => {
  tool = v as Tool;
});
bindRadios("color", (v) => {
  color = v;
});
bindRadios("width", (v) => {
  width = Number(v);
});

sketch.subscribe(() => render());
render();
