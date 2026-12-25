import { store } from "jods";
import { history } from "jods/history";

type Tool = "pen" | "line" | "rect";
type Point = { x: number; y: number };
type Shape = { tool: Tool; color: string; width: number; points: Point[] };

const PAPER_W = 600;
const PAPER_H = 400;

// The paper: every shape on it. Each write to this store is one undo step.
const doc = store({ shapes: [] as Shape[] });
const h = history(doc, { maxEntries: 1000 });

// The carpenter's choices. Not part of the paper, so not in the undo history.
const ui = store({ tool: "pen" as Tool, color: "#000000", width: 2 });

document.querySelector("#app")!.innerHTML = `
  <h1>Sketch pad</h1>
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
  <div class="buttons">
    <button type="button" id="undo">Undo</button>
    <button type="button" id="redo">Redo</button>
    <button type="button" id="clear">Clear</button>
    <button type="button" id="play">Play</button>
    <button type="button" id="download">Download</button>
  </div>
  <canvas id="paper" width="${PAPER_W}" height="${PAPER_H}" role="img" aria-label="Sketch"></canvas>
`;

const canvas = document.querySelector<HTMLCanvasElement>("#paper")!;
const ctx = canvas.getContext("2d")!;
const undoBtn = document.querySelector<HTMLButtonElement>("#undo")!;
const redoBtn = document.querySelector<HTMLButtonElement>("#redo")!;
const clearBtn = document.querySelector<HTMLButtonElement>("#clear")!;
const playBtn = document.querySelector<HTMLButtonElement>("#play")!;
const downloadBtn = document.querySelector<HTMLButtonElement>("#download")!;
const radios = document.querySelectorAll<HTMLInputElement>('input[type="radio"]');

// The shape being drawn with the button down. Not in the store until released.
let drawing: Shape | null = null;

// The replay. While it runs, `shapes` is the copy taken at the start and `shown` counts up.
let playing: { shapes: Shape[]; shown: number; timer: number } | null = null;

function drawShape(c: CanvasRenderingContext2D, s: Shape) {
  c.strokeStyle = s.color;
  c.fillStyle = s.color;
  c.lineWidth = s.width;
  c.lineCap = "round";
  c.lineJoin = "round";
  const p = s.points;
  if (s.tool === "pen") {
    if (p.length === 1) {
      c.beginPath();
      c.arc(p[0].x, p[0].y, s.width / 2, 0, Math.PI * 2);
      c.fill();
      return;
    }
    c.beginPath();
    c.moveTo(p[0].x, p[0].y);
    for (let i = 1; i < p.length; i++) c.lineTo(p[i].x, p[i].y);
    c.stroke();
  } else if (s.tool === "line") {
    c.beginPath();
    c.moveTo(p[0].x, p[0].y);
    c.lineTo(p[1].x, p[1].y);
    c.stroke();
  } else {
    const [a, b] = p;
    c.strokeRect(
      Math.min(a.x, b.x),
      Math.min(a.y, b.y),
      Math.abs(b.x - a.x),
      Math.abs(b.y - a.y),
    );
  }
}

function paint(c: CanvasRenderingContext2D, shapes: Iterable<Shape>) {
  c.fillStyle = "#ffffff";
  c.fillRect(0, 0, PAPER_W, PAPER_H);
  for (const s of shapes) drawShape(c, s);
}

function render() {
  const busy = playing !== null;

  if (playing) {
    paint(ctx, playing.shapes.slice(0, playing.shown));
  } else {
    paint(ctx, doc.shapes);
    if (drawing) drawShape(ctx, drawing);
  }

  undoBtn.disabled = busy || !h.canUndo;
  redoBtn.disabled = busy || !h.canRedo;
  clearBtn.disabled = busy;
  playBtn.disabled = busy;
  downloadBtn.disabled = busy;
  for (const r of radios) {
    r.disabled = busy;
    if (r.name === "tool") r.checked = r.value === ui.tool;
    else if (r.name === "color") r.checked = r.value === ui.color;
    else if (r.name === "width") r.checked = Number(r.value) === ui.width;
  }
}

function pos(e: MouseEvent): Point {
  const r = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - r.left) * (canvas.width / r.width),
    y: (e.clientY - r.top) * (canvas.height / r.height),
  };
}

// Ends the drawing. Commit puts the shape on the paper (one undo step); otherwise it is dropped.
function finish(commit: boolean) {
  const s = drawing;
  drawing = null;
  if (s && commit) {
    const isEmptyLine =
      s.tool !== "pen" &&
      s.points[0].x === s.points[1].x &&
      s.points[0].y === s.points[1].y;
    if (!isEmptyLine) doc.shapes.push(s);
  }
  render();
}

canvas.addEventListener("mousedown", (e) => {
  if (playing || e.button !== 0) return;
  e.preventDefault();
  if (drawing) finish(true);
  const p = pos(e);
  const tool = ui.tool;
  drawing = {
    tool,
    color: ui.color,
    width: ui.width,
    points: tool === "pen" ? [p] : [p, { ...p }],
  };
  render();
});

// Listening on window: drawing goes on when the mouse leaves the paper and comes back.
window.addEventListener("mousemove", (e) => {
  if (!drawing) return;
  const p = pos(e);
  if (drawing.tool === "pen") drawing.points.push(p);
  else drawing.points[1] = p;
  render();
});

window.addEventListener("mouseup", (e) => {
  if (!drawing || e.button !== 0) return;
  finish(true);
});

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (drawing) {
      drawing = null;
      render();
    }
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

function undo() {
  if (playing) return;
  h.undo();
  render();
}

function redo() {
  if (playing) return;
  h.redo();
  render();
}

undoBtn.addEventListener("click", undo);
redoBtn.addEventListener("click", redo);

clearBtn.addEventListener("click", () => {
  if (playing) return;
  if (doc.shapes.length > 0) doc.shapes = [];
  render();
});

playBtn.addEventListener("click", () => {
  if (playing) return;
  drawing = null;
  const state = { shapes: [...doc.shapes], shown: 0, timer: 0 };
  playing = state;
  render();
  state.timer = window.setInterval(() => {
    state.shown++;
    if (state.shown >= state.shapes.length) {
      clearInterval(state.timer);
      playing = null;
    }
    render();
  }, 1000);
});

downloadBtn.addEventListener("click", () => {
  if (playing) return;
  const off = document.createElement("canvas");
  off.width = PAPER_W;
  off.height = PAPER_H;
  const offCtx = off.getContext("2d")!;
  paint(offCtx, doc.shapes);
  const a = document.createElement("a");
  a.href = off.toDataURL("image/png");
  a.download = "sketch.png";
  a.click();
});

for (const r of radios) {
  r.addEventListener("change", () => {
    if (r.name === "tool") ui.tool = r.value as Tool;
    else if (r.name === "color") ui.color = r.value;
    else if (r.name === "width") ui.width = Number(r.value);
    render();
  });
}

doc.subscribe(render);
ui.subscribe(render);
render();
