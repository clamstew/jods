import { store } from "jods";

type Point = { x: number; y: number };
type Tool = "pen" | "line" | "rect";
type Style = { color: string; width: number };
type Shape =
  | (Style & { type: "pen"; points: Point[] })
  | (Style & { type: "line" | "rect"; from: Point; to: Point });

const W = 600;
const H = 400;

// One store holds everything. Arrays are never changed in place: every change puts a new array in.
const initial = {
  shapes: [] as Shape[], // what is on the paper, in drawing order
  past: [] as Shape[][], // earlier versions of `shapes`, for undo
  future: [] as Shape[][], // versions taken back by undo, for redo
  current: null as Shape | null, // the shape being drawn right now
  tool: "pen" as Tool,
  color: "#000000",
  width: 2,
  playing: false,
  shown: 0, // during Play: how many shapes are visible
};
type AppState = typeof initial;
const state = store(initial);

// ---- Page ----

const app = document.querySelector<HTMLDivElement>("#app")!;
app.innerHTML = `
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
    <button type="button" id="undo">Undo</button>
    <button type="button" id="redo">Redo</button>
    <button type="button" id="clear">Clear</button>
    <button type="button" id="play">Play</button>
    <button type="button" id="download">Download</button>
  </div>
  <canvas id="paper" role="img" aria-label="Sketch" width="600" height="400"></canvas>
`;

const canvas = document.getElementById("paper") as HTMLCanvasElement;
const ctx = canvas.getContext("2d")!;
const undoBtn = document.getElementById("undo") as HTMLButtonElement;
const redoBtn = document.getElementById("redo") as HTMLButtonElement;
const clearBtn = document.getElementById("clear") as HTMLButtonElement;
const playBtn = document.getElementById("play") as HTMLButtonElement;
const downloadBtn = document.getElementById("download") as HTMLButtonElement;

// ---- Drawing ----

function drawShape(c: CanvasRenderingContext2D, s: Shape) {
  c.strokeStyle = s.color;
  c.fillStyle = s.color;
  c.lineWidth = s.width;
  c.lineCap = "round";
  c.lineJoin = "round";
  c.beginPath();
  if (s.type === "pen") {
    const [first, ...rest] = s.points;
    if (rest.length === 0) {
      // A click without movement: a dot
      c.arc(first.x, first.y, s.width / 2, 0, Math.PI * 2);
      c.fill();
      return;
    }
    // One path through all points: no gaps, however fast the mouse moved
    c.moveTo(first.x, first.y);
    for (const p of rest) c.lineTo(p.x, p.y);
    c.stroke();
  } else if (s.type === "line") {
    c.moveTo(s.from.x, s.from.y);
    c.lineTo(s.to.x, s.to.y);
    c.stroke();
  } else {
    const x = Math.min(s.from.x, s.to.x);
    const y = Math.min(s.from.y, s.to.y);
    c.strokeRect(x, y, Math.abs(s.to.x - s.from.x), Math.abs(s.to.y - s.from.y));
  }
}

function paint(c: CanvasRenderingContext2D, shapes: Shape[], current: Shape | null) {
  c.fillStyle = "#ffffff";
  c.fillRect(0, 0, W, H);
  for (const s of shapes) drawShape(c, s);
  if (current) drawShape(c, current);
}

function render(s: AppState) {
  const list = s.playing ? s.shapes.slice(0, s.shown) : s.shapes;
  paint(ctx, list, s.playing ? null : s.current);
  undoBtn.disabled = s.playing || s.past.length === 0;
  redoBtn.disabled = s.playing || s.future.length === 0;
  clearBtn.disabled = s.playing;
  playBtn.disabled = s.playing;
  downloadBtn.disabled = s.playing;
}

// Maps a mouse event to paper coordinates, also when the page is scrolled
function toPaper(e: PointerEvent): Point {
  const r = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - r.left - canvas.clientLeft) * (W / canvas.clientWidth),
    y: (e.clientY - r.top - canvas.clientTop) * (H / canvas.clientHeight),
  };
}

// Returns the shape with its end moved to p. Pen adds a point unless it is the same as the last one
function extend(s: Shape, p: Point): Shape {
  if (s.type === "pen") {
    const last = s.points[s.points.length - 1];
    if (last.x === p.x && last.y === p.y) return s;
    return { ...s, points: [...s.points, p] };
  }
  return { ...s, to: p };
}

// ---- Undo, redo, clear ----

function commit(shape: Shape) {
  const s = state.getState();
  state.setState({
    past: [...s.past, s.shapes],
    future: [],
    shapes: [...s.shapes, shape],
    current: null,
  });
}

function undo() {
  const s = state.getState();
  if (s.playing || s.past.length === 0) return;
  state.setState({
    past: s.past.slice(0, -1),
    future: [...s.future, s.shapes],
    shapes: s.past[s.past.length - 1],
  });
}

function redo() {
  const s = state.getState();
  if (s.playing || s.future.length === 0) return;
  state.setState({
    past: [...s.past, s.shapes],
    future: s.future.slice(0, -1),
    shapes: s.future[s.future.length - 1],
  });
}

function clear() {
  const s = state.getState();
  if (s.playing || s.shapes.length === 0) return;
  state.setState({ past: [...s.past, s.shapes], future: [], shapes: [] });
}

// ---- Drawing with the mouse ----

let dragging = false;

// Gives up the shape being drawn; it is not kept
function abortDrag() {
  if (!dragging) return;
  dragging = false;
  state.setState({ current: null });
}

function finish(e: PointerEvent) {
  if (!dragging) return;
  dragging = false;
  const cur = state.getState().current;
  if (!cur) return;
  const shape = extend(cur, toPaper(e));
  // A line or rectangle without any movement is not a shape
  if (shape.type !== "pen" && shape.from.x === shape.to.x && shape.from.y === shape.to.y) {
    state.setState({ current: null });
    return;
  }
  commit(shape);
}

canvas.addEventListener("pointerdown", (e) => {
  const s = state.getState();
  if (s.playing || dragging || e.button !== 0) return;
  e.preventDefault();
  dragging = true;
  canvas.setPointerCapture(e.pointerId); // keeps the moves and the release when the mouse leaves the paper
  const p = toPaper(e);
  const style = { color: s.color, width: s.width };
  const kind = s.tool;
  const current: Shape =
    kind === "pen"
      ? { ...style, type: "pen", points: [p] }
      : { ...style, type: kind, from: p, to: p };
  state.setState({ current });
});

canvas.addEventListener("pointermove", (e) => {
  if (!dragging) return;
  if (e.buttons === 0) {
    // The button was released where we did not hear it
    finish(e);
    return;
  }
  const cur = state.getState().current;
  if (cur) state.setState({ current: extend(cur, toPaper(e)) });
});

canvas.addEventListener("pointerup", finish);
canvas.addEventListener("pointercancel", finish);

// ---- Play ----

let timer: number | undefined;

function play() {
  const s = state.getState();
  if (s.playing || s.shapes.length === 0) return;
  abortDrag();
  const n = s.shapes.length;
  let k = 0;
  state.setState({ playing: true, shown: 0 });
  timer = window.setInterval(() => {
    k++;
    if (k < n) {
      state.setState({ shown: k });
    } else {
      window.clearInterval(timer);
      timer = undefined;
      state.setState({ shown: 0, playing: false });
    }
  }, 1000);
}

// ---- Download ----

function download() {
  const s = state.getState();
  if (s.playing) return;
  const out = document.createElement("canvas");
  out.width = W;
  out.height = H;
  paint(out.getContext("2d")!, s.shapes, s.current);
  out.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "sketch.png";
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }, "image/png");
}

// ---- Wiring ----

app.addEventListener("change", (e) => {
  const input = e.target as HTMLInputElement;
  if (input.name === "tool") state.setState({ tool: input.value as Tool });
  else if (input.name === "color") state.setState({ color: input.value });
  else if (input.name === "width") state.setState({ width: Number(input.value) });
});

undoBtn.addEventListener("click", undo);
redoBtn.addEventListener("click", redo);
clearBtn.addEventListener("click", clear);
playBtn.addEventListener("click", play);
downloadBtn.addEventListener("click", download);

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    abortDrag();
    return;
  }
  if (!(e.ctrlKey || e.metaKey)) return;
  const key = e.key.toLowerCase();
  if (key === "z") {
    e.preventDefault();
    undo();
  } else if (key === "y") {
    e.preventDefault();
    redo();
  }
});

// Runs now, and after every change of the state
state.subscribe((s) => render(s));
