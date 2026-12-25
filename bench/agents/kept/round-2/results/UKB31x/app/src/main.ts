import { store } from "jods";

type Tool = "pen" | "line" | "rect";
type Point = { x: number; y: number };
// A pen stroke has any number of points. A line or a rectangle has two: from, to.
type Shape = { tool: Tool; color: string; width: number; points: Point[] };

const W = 600;
const H = 400;

// The state of the paper. Every change is seen at once by the subscriber below.
const state = store({
  shapes: [] as Shape[], // what is on the paper, in drawing order
  draft: null as Shape | null, // what is being drawn right now
  past: [] as Shape[][], // earlier versions of `shapes`, for Undo
  future: [] as Shape[][], // versions taken back by Undo, for Redo
  tool: "pen" as Tool,
  color: "#000000",
  width: 2,
  playing: false,
});

document.querySelector<HTMLDivElement>("#app")!.innerHTML = `
  <h1>Sketch pad</h1>
  <div class="bar">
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
  <div class="bar">
    <button id="undo">Undo</button>
    <button id="redo">Redo</button>
    <button id="clear">Clear</button>
    <button id="play">Play</button>
    <button id="download">Download</button>
  </div>
  <canvas id="paper" role="img" aria-label="Sketch" width="600" height="400"></canvas>
`;

const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;
const canvas = $<HTMLCanvasElement>("#paper");
const ctx = canvas.getContext("2d")!;
const undoBtn = $<HTMLButtonElement>("#undo");
const redoBtn = $<HTMLButtonElement>("#redo");
const clearBtn = $<HTMLButtonElement>("#clear");
const playBtn = $<HTMLButtonElement>("#play");
const downloadBtn = $<HTMLButtonElement>("#download");
const radios = [...document.querySelectorAll<HTMLInputElement>("input[type=radio]")];

// Pointer id of the drawing in progress, or null
let active: number | null = null;

function same(a: Point, b: Point): boolean {
  return a.x === b.x && a.y === b.y;
}

// Pointer position in paper pixels. Works after scrolling, and when the paper is shown at another size.
function toPaper(e: PointerEvent): Point {
  const r = canvas.getBoundingClientRect();
  return { x: ((e.clientX - r.left) * W) / r.width, y: ((e.clientY - r.top) * H) / r.height };
}

function paint(s: Shape) {
  ctx.strokeStyle = s.color;
  ctx.fillStyle = s.color;
  ctx.lineWidth = s.width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const [a, b] = s.points;
  if (s.tool === "pen") {
    if (s.points.length === 1) {
      // A click without moving: a dot
      ctx.beginPath();
      ctx.arc(a.x, a.y, s.width / 2, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    for (const p of s.points.slice(1)) ctx.lineTo(p.x, p.y);
    ctx.stroke();
  } else if (s.tool === "line") {
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  } else {
    // Only the four sides, from one corner to the other, in any direction
    ctx.strokeRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y));
  }
}

function draw() {
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);
  for (const s of state.shapes) paint(s);
  if (state.draft) paint(state.draft);
}

// Shows the state on the buttons and radios, and redraws the paper
function sync() {
  for (const r of radios) {
    r.checked =
      r.name === "tool" ? r.value === state.tool
      : r.name === "color" ? r.value === state.color
      : Number(r.value) === state.width;
  }
  const busy = state.playing;
  undoBtn.disabled = busy || state.past.length === 0;
  redoBtn.disabled = busy || state.future.length === 0;
  clearBtn.disabled = busy;
  playBtn.disabled = busy;
  downloadBtn.disabled = busy;
  draw();
}

// Adds a finished shape. Nothing can be redone after it.
function commit(shape: Shape) {
  state.past = [...state.past, state.shapes];
  state.future = [];
  state.shapes = [...state.shapes, shape];
  state.draft = null;
}

function undo() {
  if (state.playing || active !== null || state.past.length === 0) return;
  const prev = state.past[state.past.length - 1];
  state.future = [...state.future, state.shapes];
  state.past = state.past.slice(0, -1);
  state.shapes = prev;
}

function redo() {
  if (state.playing || active !== null || state.future.length === 0) return;
  const next = state.future[state.future.length - 1];
  state.past = [...state.past, state.shapes];
  state.future = state.future.slice(0, -1);
  state.shapes = next;
}

function clear() {
  if (state.playing || active !== null || state.shapes.length === 0) return;
  state.past = [...state.past, state.shapes];
  state.future = [];
  state.shapes = [];
}

// Shows the sketch shape by shape, one per second, then leaves it as it was
function play() {
  const final = state.shapes;
  if (state.playing || active !== null || final.length === 0) return;
  state.playing = true;
  state.shapes = [];
  final.forEach((_, i) => {
    window.setTimeout(() => {
      state.shapes = final.slice(0, i + 1);
      if (i === final.length - 1) state.playing = false;
    }, (i + 1) * 1000);
  });
}

function download() {
  if (state.playing) return;
  // The paper is white and holds only what is drawn, so it is the picture itself
  canvas.toBlob((blob) => {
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

function release(e: PointerEvent) {
  if (active === null || e.pointerId !== active) return;
  active = null;
  const d = state.draft;
  if (!d) return;
  const p = toPaper(e);
  const pts = d.points;
  if (d.tool === "pen") {
    if (!same(pts[pts.length - 1], p)) pts.push(p);
  } else {
    pts[1] = p;
    if (same(pts[0], pts[1])) {
      // A line or rectangle without movement is nothing
      state.draft = null;
      return;
    }
  }
  commit({ ...d, points: pts });
}

function moveDraw(e: PointerEvent) {
  if (active === null || e.pointerId !== active) return;
  // The button was let go somewhere we did not see
  if (e.buttons === 0) {
    release(e);
    return;
  }
  const d = state.draft;
  if (!d) return;
  const pts = d.points;
  const events = e.getCoalescedEvents();
  for (const ev of events.length ? events : [e]) {
    const p = toPaper(ev);
    if (d.tool === "pen") {
      if (!same(pts[pts.length - 1], p)) pts.push(p);
    } else {
      pts[1] = p;
    }
  }
  state.draft = { ...d, points: pts };
}

canvas.addEventListener("pointerdown", (e) => {
  if (state.playing || active !== null || e.button !== 0) return;
  active = e.pointerId;
  try {
    canvas.setPointerCapture(e.pointerId);
  } catch {
    // The window listeners below still follow the mouse
  }
  const p = toPaper(e);
  state.draft = {
    tool: state.tool,
    color: state.color,
    width: state.width,
    points: state.tool === "pen" ? [p] : [p, p],
  };
});

// On the window: drawing goes on outside the paper, and ends when the button is released anywhere
window.addEventListener("pointermove", moveDraw);
window.addEventListener("pointerup", release);
window.addEventListener("pointercancel", release);

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (active !== null) {
      active = null;
      state.draft = null;
    }
    return;
  }
  if (e.ctrlKey || e.metaKey) {
    const key = e.key.toLowerCase();
    if (key === "z" && !e.shiftKey) {
      e.preventDefault();
      undo();
    } else if (key === "y") {
      e.preventDefault();
      redo();
    }
  }
});

for (const r of radios) {
  r.addEventListener("change", () => {
    if (r.name === "tool") state.tool = r.value as Tool;
    else if (r.name === "color") state.color = r.value;
    else state.width = Number(r.value);
  });
}

undoBtn.addEventListener("click", undo);
redoBtn.addEventListener("click", redo);
clearBtn.addEventListener("click", clear);
playBtn.addEventListener("click", play);
downloadBtn.addEventListener("click", download);

state.subscribe(sync);
