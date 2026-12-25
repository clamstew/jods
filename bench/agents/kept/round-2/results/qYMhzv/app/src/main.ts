import { store } from "jods";
import { history } from "jods/history";
import { batch } from "jods/batch";

type Pt = { x: number; y: number };
type Tool = "pen" | "line" | "rect";
// Pen: points is the whole stroke. Line and rectangle: points is [from, to].
type Shape = { kind: Tool; color: string; width: number; points: Pt[] };

const PAPER_W = 600;
const PAPER_H = 400;

// The sketch. Only this is in the history, so each write below is one undo step.
const doc = store({ shapes: [] as Shape[] });
const hist = history(doc, { maxEntries: 1000 });

// Choices and the shape being drawn are kept outside the store, so they make no undo steps.
let tool: Tool = "pen";
let color = "#000000";
let width = 2;
let drawing: Shape | null = null;
let playing = false;
let playCount = 0;

document.querySelector<HTMLDivElement>("#app")!.innerHTML = `
  <h1>Sketch pad</h1>
  <div class="row">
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
  <div class="row">
    <button id="undo" type="button">Undo</button>
    <button id="redo" type="button">Redo</button>
    <button id="clear" type="button">Clear</button>
    <button id="play" type="button">Play</button>
    <button id="download" type="button">Download</button>
  </div>
  <div class="paper">
    <canvas id="paper" role="img" aria-label="Sketch" width="${PAPER_W}" height="${PAPER_H}"></canvas>
  </div>
`;

function $<T extends Element>(selector: string): T {
  const el = document.querySelector<T>(selector);
  if (!el) throw new Error(`Missing element ${selector}`);
  return el;
}

const canvas = $<HTMLCanvasElement>("#paper");
const ctx = canvas.getContext("2d")!;
const undoBtn = $<HTMLButtonElement>("#undo");
const redoBtn = $<HTMLButtonElement>("#redo");
const clearBtn = $<HTMLButtonElement>("#clear");
const playBtn = $<HTMLButtonElement>("#play");
const downloadBtn = $<HTMLButtonElement>("#download");
const radios = Array.from(
  document.querySelectorAll<HTMLInputElement>("#app input[type=radio]"),
);

function drawShape(c: CanvasRenderingContext2D, s: Shape): void {
  c.strokeStyle = s.color;
  c.fillStyle = s.color;
  c.lineWidth = s.width;
  c.lineCap = "round";
  c.lineJoin = "round";
  const pts = s.points;
  const [a, b] = [pts[0], pts[pts.length - 1]];
  if (s.kind === "pen") {
    const allSame = pts.every((p) => p.x === a.x && p.y === a.y);
    if (allSame) {
      // A click without a move: a dot.
      c.beginPath();
      c.arc(a.x, a.y, s.width / 2, 0, Math.PI * 2);
      c.fill();
      return;
    }
    c.beginPath();
    c.moveTo(a.x, a.y);
    for (let i = 1; i < pts.length; i++) c.lineTo(pts[i].x, pts[i].y);
    c.stroke();
  } else if (s.kind === "line") {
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

function paint(c: CanvasRenderingContext2D, shapes: readonly Shape[]): void {
  c.fillStyle = "#ffffff";
  c.fillRect(0, 0, PAPER_W, PAPER_H);
  for (const s of shapes) drawShape(c, s);
}

// Draws the paper: what is stored, or only the first playCount shapes while playing,
// plus the shape being drawn right now.
function render(): void {
  const shapes = playing ? doc.shapes.slice(0, playCount) : doc.shapes;
  paint(ctx, shapes);
  if (drawing && !playing) drawShape(ctx, drawing);
}

// Shows the paper and sets which buttons can be used. Call after every change.
function refresh(): void {
  render();
  undoBtn.disabled = playing || !hist.canUndo;
  redoBtn.disabled = playing || !hist.canRedo;
  clearBtn.disabled = playing;
  playBtn.disabled = playing;
  downloadBtn.disabled = playing;
  for (const r of radios) r.disabled = playing;
}

function toPaper(e: MouseEvent): Pt {
  const r = canvas.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}

function setEnd(s: Shape, p: Pt): void {
  if (s.kind === "pen") s.points.push(p);
  else s.points[1] = p;
}

// Ends the drawing. The shape goes into the store as one write, so it is one undo step.
function finish(p?: Pt): void {
  const shape = drawing;
  if (!shape) return;
  drawing = null;
  if (p) setEnd(shape, p);
  const [a, b] = [shape.points[0], shape.points[shape.points.length - 1]];
  // A line or rectangle with no size is not drawn.
  if (shape.kind !== "pen" && a.x === b.x && a.y === b.y) {
    refresh();
    return;
  }
  batch(doc, () => {
    doc.shapes.push(shape);
  });
  refresh();
}

canvas.addEventListener("mousedown", (e) => {
  if (playing || drawing || e.button !== 0) return;
  e.preventDefault();
  const p = toPaper(e);
  drawing = {
    kind: tool,
    color,
    width,
    points: [p, { x: p.x, y: p.y }],
  };
  render();
});

// Listening on the window keeps drawing going when the mouse leaves the paper and comes back,
// and a release outside the paper still ends the drawing.
window.addEventListener("mousemove", (e) => {
  if (!drawing) return;
  setEnd(drawing, toPaper(e));
  render();
});

window.addEventListener("mouseup", (e) => {
  if (!drawing) return;
  finish(toPaper(e));
});

function undo(): void {
  if (playing || !hist.canUndo) return;
  hist.undo();
  refresh();
}

function redo(): void {
  if (playing || !hist.canRedo) return;
  hist.redo();
  refresh();
}

function clear(): void {
  if (playing || doc.shapes.length === 0) return;
  batch(doc, () => {
    doc.shapes = [];
  });
  refresh();
}

// One shape appears after one second, and one more each second. Nothing is written to the store.
function play(): void {
  const total = doc.shapes.length;
  if (playing || drawing || total === 0) return;
  playing = true;
  playCount = 0;
  refresh();
  const timer = window.setInterval(() => {
    playCount++;
    if (playCount >= total) {
      window.clearInterval(timer);
      playing = false;
    }
    refresh();
  }, 1000);
}

function download(): void {
  if (playing) return;
  const out = document.createElement("canvas");
  out.width = PAPER_W;
  out.height = PAPER_H;
  paint(out.getContext("2d")!, doc.shapes);
  const a = document.createElement("a");
  a.href = out.toDataURL("image/png");
  a.download = "sketch.png";
  document.body.append(a);
  a.click();
  a.remove();
}

for (const r of radios) {
  r.addEventListener("change", () => {
    if (r.name === "tool") tool = r.value as Tool;
    else if (r.name === "color") color = r.value;
    else if (r.name === "width") width = Number(r.value);
  });
}

undoBtn.addEventListener("click", undo);
redoBtn.addEventListener("click", redo);
clearBtn.addEventListener("click", clear);
playBtn.addEventListener("click", play);
downloadBtn.addEventListener("click", download);

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (drawing) {
      drawing = null;
      refresh();
    }
    return;
  }
  const mod = e.ctrlKey || e.metaKey;
  if (!mod || e.altKey || e.shiftKey) return;
  const key = e.key.toLowerCase();
  if (key === "z") {
    e.preventDefault();
    undo();
  } else if (key === "y") {
    e.preventDefault();
    redo();
  }
});

refresh();
