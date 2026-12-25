import { computed, store } from "jods";

type Point = { x: number; y: number };
type Tool = "pen" | "line" | "rect";
type Shape =
  | { kind: "pen"; color: string; width: number; points: Point[] }
  | { kind: "line"; color: string; width: number; from: Point; to: Point }
  | { kind: "rect"; color: string; width: number; from: Point; to: Point };

const PAPER_W = 600;
const PAPER_H = 400;

// State. Every change makes a new array or object, so undo steps stay as they were.
const app = store({
  tool: "pen" as Tool,
  color: "#000000",
  width: 2,
  shapes: [] as Shape[], // what is on the paper, in drawing order
  current: null as Shape | null, // what is being drawn right now
  past: [] as Shape[][], // earlier states of `shapes`, for undo
  future: [] as Shape[][], // states taken back, for redo
  playing: false,
  shown: 0, // during Play: how many shapes are visible
  canUndo: computed((): boolean => app.past.length > 0),
  canRedo: computed((): boolean => app.future.length > 0),
});

// Page
document.querySelector<HTMLDivElement>("#app")!.innerHTML = `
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
  <canvas id="paper" role="img" aria-label="Sketch" width="${PAPER_W}" height="${PAPER_H}"></canvas>
  <div class="buttons">
    <button id="undo" type="button">Undo</button>
    <button id="redo" type="button">Redo</button>
    <button id="clear" type="button">Clear</button>
    <button id="play" type="button">Play</button>
    <button id="download" type="button">Download</button>
  </div>
`;

const canvas = document.querySelector<HTMLCanvasElement>("#paper")!;
const ctx = canvas.getContext("2d")!;
const radios = document.querySelectorAll<HTMLInputElement>('input[type="radio"]');
const undoBtn = document.querySelector<HTMLButtonElement>("#undo")!;
const redoBtn = document.querySelector<HTMLButtonElement>("#redo")!;
const clearBtn = document.querySelector<HTMLButtonElement>("#clear")!;
const playBtn = document.querySelector<HTMLButtonElement>("#play")!;
const downloadBtn = document.querySelector<HTMLButtonElement>("#download")!;

// Drawing helpers
function drawShape(s: Shape) {
  ctx.strokeStyle = s.color;
  ctx.fillStyle = s.color;
  ctx.lineWidth = s.width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (s.kind === "pen") {
    if (s.points.length === 1) {
      // A click without a move: a dot
      const p = s.points[0];
      ctx.beginPath();
      ctx.arc(p.x, p.y, s.width / 2, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    ctx.beginPath();
    ctx.moveTo(s.points[0].x, s.points[0].y);
    for (const p of s.points.slice(1)) ctx.lineTo(p.x, p.y);
    ctx.stroke();
  } else if (s.kind === "line") {
    ctx.beginPath();
    ctx.moveTo(s.from.x, s.from.y);
    ctx.lineTo(s.to.x, s.to.y);
    ctx.stroke();
  } else {
    ctx.strokeRect(
      Math.min(s.from.x, s.to.x),
      Math.min(s.from.y, s.to.y),
      Math.abs(s.to.x - s.from.x),
      Math.abs(s.to.y - s.from.y),
    );
  }
}

// Paints the paper and the controls from the state. Runs after every change.
function render() {
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, PAPER_W, PAPER_H);
  let visible: Shape[];
  if (app.playing) visible = app.shapes.slice(0, app.shown);
  else if (app.current) visible = [...app.shapes, app.current];
  else visible = app.shapes;
  for (const s of visible) drawShape(s);

  const values: Record<string, string> = {
    tool: app.tool,
    color: app.color,
    width: String(app.width),
  };
  for (const input of radios) input.checked = input.value === values[input.name];

  undoBtn.disabled = app.playing || !app.canUndo;
  redoBtn.disabled = app.playing || !app.canRedo;
  clearBtn.disabled = app.playing;
  playBtn.disabled = app.playing;
  downloadBtn.disabled = app.playing;
}

function pos(e: MouseEvent): Point {
  const r = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - r.left) * (canvas.width / r.width),
    y: (e.clientY - r.top) * (canvas.height / r.height),
  };
}

function newShape(p: Point): Shape {
  const base = { color: app.color, width: app.width };
  if (app.tool === "pen") return { kind: "pen", ...base, points: [p] };
  if (app.tool === "line") return { kind: "line", ...base, from: p, to: p };
  return { kind: "rect", ...base, from: p, to: p };
}

// Moves the end of the shape being drawn to point p.
function extend(s: Shape, p: Point): Shape {
  if (s.kind === "pen") {
    const last = s.points[s.points.length - 1];
    if (last.x === p.x && last.y === p.y) return s;
    return { ...s, points: [...s.points, p] };
  }
  return { ...s, to: p };
}

function isEmpty(s: Shape): boolean {
  return s.kind !== "pen" && s.from.x === s.to.x && s.from.y === s.to.y;
}

// Undo and redo
function commit(s: Shape) {
  app.past = [...app.past, app.shapes];
  app.future = [];
  app.shapes = [...app.shapes, s];
}

function undo() {
  if (app.playing || app.current || app.past.length === 0) return;
  const prev = app.past[app.past.length - 1];
  app.past = app.past.slice(0, -1);
  app.future = [...app.future, app.shapes];
  app.shapes = prev;
}

function redo() {
  if (app.playing || app.current || app.future.length === 0) return;
  const next = app.future[app.future.length - 1];
  app.future = app.future.slice(0, -1);
  app.past = [...app.past, app.shapes];
  app.shapes = next;
}

function clear() {
  if (app.playing || app.current || app.shapes.length === 0) return;
  app.past = [...app.past, app.shapes];
  app.future = [];
  app.shapes = [];
}

// Play: the shapes come back one per second, in drawing order
function play() {
  const n = app.shapes.length;
  if (app.playing || app.current || n === 0) return;
  app.shown = 0;
  app.playing = true;
  for (let i = 1; i <= n; i++) {
    window.setTimeout(() => {
      if (i < n) {
        app.shown = i;
      } else {
        app.shown = 0;
        app.playing = false;
      }
    }, i * 1000);
  }
}

// Download: the paper is the canvas, which is always up to date
function download() {
  if (app.playing) return;
  const a = document.createElement("a");
  a.href = canvas.toDataURL("image/png");
  a.download = "sketch.png";
  a.click();
}

// Events
canvas.addEventListener("mousedown", (e) => {
  if (e.button !== 0 || app.playing || app.current) return;
  e.preventDefault();
  app.current = newShape(pos(e));
});

// Listening on the window keeps drawing going when the mouse leaves the paper,
// and the release ends it wherever it happens.
window.addEventListener("mousemove", (e) => {
  const s = app.current;
  if (!s) return;
  app.current = extend(s, pos(e));
});

window.addEventListener("mouseup", (e) => {
  const s = app.current;
  if (!s || e.button !== 0) return;
  const done = extend(s, pos(e));
  app.current = null;
  if (!isEmpty(done)) commit(done);
});

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    app.current = null;
    return;
  }
  const key = e.key.toLowerCase();
  if (e.ctrlKey && key === "z") {
    e.preventDefault();
    undo();
  } else if (e.ctrlKey && key === "y") {
    e.preventDefault();
    redo();
  }
});

for (const input of radios) {
  input.addEventListener("change", () => {
    if (input.name === "tool") app.tool = input.value as Tool;
    else if (input.name === "color") app.color = input.value;
    else app.width = Number(input.value);
  });
}

undoBtn.addEventListener("click", undo);
redoBtn.addEventListener("click", redo);
clearBtn.addEventListener("click", clear);
playBtn.addEventListener("click", play);
downloadBtn.addEventListener("click", download);

app.subscribe(render);
