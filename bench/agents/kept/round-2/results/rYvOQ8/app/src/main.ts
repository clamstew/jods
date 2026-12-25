import { store } from "jods";
import { history } from "jods/history";

type Pt = { x: number; y: number };
type Tool = "pen" | "line" | "rect";
type Shape = { tool: Tool; color: string; width: number; points: Pt[] };

const W = 600;
const H = 400;
const PLAY_STEP_MS = 1000;

// What is on the paper. Each write here is one undo step.
const sketch = store({ shapes: [] as Shape[] });
const steps = history(sketch, { maxEntries: 10000 });

// Choices and play state. Not part of the undo history.
const ui = store({
  tool: "pen" as Tool,
  color: "#000000",
  width: 2,
  playing: false,
  playCount: 0, // while playing: how many shapes are shown
});

const app = document.querySelector<HTMLDivElement>("#app")!;
app.innerHTML = `
  <h1>Sketch pad</h1>
  <div class="controls">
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
  <div class="controls">
    <button type="button" id="undo">Undo</button>
    <button type="button" id="redo">Redo</button>
    <button type="button" id="clear">Clear</button>
    <button type="button" id="play">Play</button>
    <button type="button" id="download">Download</button>
  </div>
  <canvas role="img" aria-label="Sketch" width="${W}" height="${H}"></canvas>
`;

const canvas = document.querySelector<HTMLCanvasElement>("canvas")!;
const ctx = canvas.getContext("2d")!;
const undoBtn = document.querySelector<HTMLButtonElement>("#undo")!;
const redoBtn = document.querySelector<HTMLButtonElement>("#redo")!;
const clearBtn = document.querySelector<HTMLButtonElement>("#clear")!;
const playBtn = document.querySelector<HTMLButtonElement>("#play")!;
const downloadBtn = document.querySelector<HTMLButtonElement>("#download")!;

// ---- Drawing -------------------------------------------------------------

// The shape being drawn now. It is on the paper, but not in the store yet.
let draft: Shape | null = null;
let pointerId: number | null = null;

function drawShape(c: CanvasRenderingContext2D, s: Shape) {
  c.strokeStyle = s.color;
  c.fillStyle = s.color;
  c.lineWidth = s.width;
  c.lineCap = "round";
  c.lineJoin = "round";
  const a = s.points[0];
  const b = s.points[s.points.length - 1];
  c.beginPath();
  if (s.tool === "pen") {
    if (s.points.length === 1) {
      // A click without moving: a dot
      c.arc(a.x, a.y, s.width / 2, 0, Math.PI * 2);
      c.fill();
      return;
    }
    c.moveTo(a.x, a.y);
    for (let i = 1; i < s.points.length; i++) c.lineTo(s.points[i].x, s.points[i].y);
    c.stroke();
  } else if (s.tool === "line") {
    c.moveTo(a.x, a.y);
    c.lineTo(b.x, b.y);
    c.stroke();
  } else {
    c.rect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y));
    c.stroke();
  }
}

function paint(c: CanvasRenderingContext2D, shapes: Shape[]) {
  c.fillStyle = "#ffffff";
  c.fillRect(0, 0, W, H);
  for (const s of shapes) drawShape(c, s);
}

function redraw() {
  if (ui.playing) {
    paint(ctx, sketch.shapes.slice(0, ui.playCount));
  } else {
    paint(ctx, draft ? [...sketch.shapes, draft] : [...sketch.shapes]);
  }
  undoBtn.disabled = ui.playing || !steps.canUndo;
  redoBtn.disabled = ui.playing || !steps.canRedo;
  clearBtn.disabled = ui.playing;
  playBtn.disabled = ui.playing;
  downloadBtn.disabled = ui.playing;
}

// Mouse position in paper pixels, also when the page is scrolled
function toPaper(e: PointerEvent): Pt {
  const r = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - r.left) * canvas.width) / r.width,
    y: ((e.clientY - r.top) * canvas.height) / r.height,
  };
}

// Ends the drawing. With commit, the shape becomes one step in the history.
function finish(commit: boolean) {
  if (!draft) return;
  const shape = draft;
  const id = pointerId;
  draft = null;
  pointerId = null;
  if (id !== null && canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
  if (commit) {
    const a = shape.points[0];
    const b = shape.points[shape.points.length - 1];
    // A line or rectangle without any size is not kept
    const empty = shape.tool !== "pen" && a.x === b.x && a.y === b.y;
    if (!empty) sketch.shapes = [...sketch.shapes, shape];
  }
  redraw();
}

canvas.addEventListener("pointerdown", (e) => {
  if (ui.playing || draft || e.button !== 0) return;
  e.preventDefault();
  const p = toPaper(e);
  draft = {
    tool: ui.tool,
    color: ui.color,
    width: ui.width,
    points: ui.tool === "pen" ? [p] : [p, p],
  };
  pointerId = e.pointerId;
  // Keeps the events coming when the mouse leaves the paper
  canvas.setPointerCapture(e.pointerId);
  redraw();
});

canvas.addEventListener("pointermove", (e) => {
  if (!draft || e.pointerId !== pointerId) return;
  if (draft.tool === "pen") {
    const list = e.getCoalescedEvents?.() ?? [];
    for (const ev of list.length ? list : [e]) {
      const p = toPaper(ev);
      const last = draft.points[draft.points.length - 1];
      if (p.x !== last.x || p.y !== last.y) draft.points.push(p);
    }
  } else {
    draft.points[1] = toPaper(e);
  }
  redraw();
});

function end(e: PointerEvent) {
  if (e.pointerId === pointerId) finish(true);
}
canvas.addEventListener("pointerup", end);
canvas.addEventListener("pointercancel", end);
canvas.addEventListener("lostpointercapture", end);

// ---- Choices -------------------------------------------------------------

function onChoice(name: string, apply: (value: string) => void) {
  document.querySelectorAll<HTMLInputElement>(`input[name="${name}"]`).forEach((input) => {
    input.addEventListener("change", () => {
      if (input.checked) apply(input.value);
    });
  });
}
onChoice("tool", (v) => (ui.tool = v as Tool));
onChoice("color", (v) => (ui.color = v));
onChoice("width", (v) => (ui.width = Number(v)));

// ---- Undo, redo, clear ---------------------------------------------------

function undo() {
  if (!ui.playing && steps.canUndo) steps.undo();
  redraw();
}

function redo() {
  if (!ui.playing && steps.canRedo) steps.redo();
  redraw();
}

undoBtn.addEventListener("click", undo);
redoBtn.addEventListener("click", redo);

clearBtn.addEventListener("click", () => {
  if (ui.playing || sketch.shapes.length === 0) return;
  sketch.shapes = [];
});

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    finish(false);
    return;
  }
  if (!e.ctrlKey || e.shiftKey || e.altKey) return;
  const key = e.key.toLowerCase();
  if (key === "z") {
    e.preventDefault();
    undo();
  } else if (key === "y") {
    e.preventDefault();
    redo();
  }
});

// ---- Play ----------------------------------------------------------------

playBtn.addEventListener("click", () => {
  const n = sketch.shapes.length;
  if (ui.playing || n === 0) return;
  finish(false);
  ui.playCount = 0;
  ui.playing = true;
  for (let i = 1; i <= n; i++) {
    setTimeout(() => {
      ui.playCount = i;
      if (i === n) ui.playing = false;
    }, i * PLAY_STEP_MS);
  }
});

// ---- Download ------------------------------------------------------------

downloadBtn.addEventListener("click", () => {
  if (ui.playing) return;
  const out = document.createElement("canvas");
  out.width = W;
  out.height = H;
  const outCtx = out.getContext("2d")!;
  paint(outCtx, draft ? [...sketch.shapes, draft] : [...sketch.shapes]);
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
});

// ---- Start ---------------------------------------------------------------

sketch.subscribe(redraw);
ui.subscribe(redraw);
redraw();
