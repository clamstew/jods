import { store } from "jods";
import { history } from "jods/history";

type Tool = "pen" | "line" | "rect";
type Pt = { x: number; y: number };
type Shape = { tool: Tool; color: string; width: number; points: Pt[] };
type Draft = Shape & { pointerId: number };

const W = 600;
const H = 400;

// What is on the paper. Every write here is one undo step.
const sketch = store({ shapes: [] as Shape[] });
const hist = history(sketch, { maxEntries: 1000 });

// Choices and playback. Not part of undo.
const ui = store({
  tool: "pen" as Tool,
  color: "#000000",
  width: 2,
  playing: false,
  shown: 0,
});

const app = document.querySelector<HTMLDivElement>("#app")!;
app.innerHTML = `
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

function byId<T extends HTMLElement>(id: string): T {
  return app.querySelector<T>(`#${id}`)!;
}

const paper = byId<HTMLCanvasElement>("paper");
const ctx = paper.getContext("2d")!;
const undoBtn = byId<HTMLButtonElement>("undo");
const redoBtn = byId<HTMLButtonElement>("redo");
const clearBtn = byId<HTMLButtonElement>("clear");
const playBtn = byId<HTMLButtonElement>("play");
const downloadBtn = byId<HTMLButtonElement>("download");

// The stroke being drawn right now. It is not in the store until the button is released.
let drag: Draft | null = null;
let timer: number | undefined;

function paintShape(c: CanvasRenderingContext2D, s: Shape): void {
  c.strokeStyle = s.color;
  c.fillStyle = s.color;
  c.lineWidth = s.width;
  c.lineCap = "round";
  c.lineJoin = "round";
  const [a, b] = s.points;
  if (!a) return;
  if (s.tool === "pen") {
    if (s.points.length === 1) {
      c.beginPath();
      c.arc(a.x, a.y, s.width / 2, 0, Math.PI * 2);
      c.fill();
    } else {
      c.beginPath();
      c.moveTo(a.x, a.y);
      for (const p of s.points.slice(1)) c.lineTo(p.x, p.y);
      c.stroke();
    }
  } else if (b) {
    if (s.tool === "line") {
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
}

function paint(c: CanvasRenderingContext2D, shapes: Shape[]): void {
  c.fillStyle = "#ffffff";
  c.fillRect(0, 0, W, H);
  for (const s of shapes) paintShape(c, s);
}

function redraw(): void {
  // While playing, show only the first `shown` shapes.
  const shapes = ui.playing ? sketch.shapes.slice(0, ui.shown) : sketch.shapes;
  paint(ctx, shapes);
  if (drag) paintShape(ctx, drag);
}

function sync(): void {
  const busy = ui.playing;
  undoBtn.disabled = busy || !hist.canUndo;
  redoBtn.disabled = busy || !hist.canRedo;
  clearBtn.disabled = busy;
  playBtn.disabled = busy;
  downloadBtn.disabled = busy;
}

function afterChange(): void {
  sync();
  redraw();
}

function cancelDrag(): void {
  drag = null;
}

function toPaper(e: PointerEvent): Pt {
  const r = paper.getBoundingClientRect();
  return {
    x: (e.clientX - r.left) * (paper.width / r.width),
    y: (e.clientY - r.top) * (paper.height / r.height),
  };
}

function finish(): void {
  const d = drag;
  if (!d) return;
  drag = null;
  const a = d.points[0]!;
  const b = d.points[d.points.length - 1]!;
  // A line or rectangle without movement is not kept.
  if (d.tool !== "pen" && a.x === b.x && a.y === b.y) {
    redraw();
    return;
  }
  sketch.shapes.push({
    tool: d.tool,
    color: d.color,
    width: d.width,
    points: d.points,
  });
  afterChange();
}

function undo(): void {
  if (ui.playing) return;
  cancelDrag();
  hist.undo();
  afterChange();
}

function redo(): void {
  if (ui.playing) return;
  cancelDrag();
  hist.redo();
  afterChange();
}

function clear(): void {
  if (ui.playing || sketch.shapes.length === 0) return;
  cancelDrag();
  sketch.shapes = [];
  afterChange();
}

function play(): void {
  const total = sketch.shapes.length;
  if (ui.playing || total === 0) return;
  cancelDrag();
  ui.playing = true;
  ui.shown = 0;
  afterChange();
  timer = window.setInterval(() => {
    ui.shown += 1;
    if (ui.shown >= total) {
      window.clearInterval(timer);
      timer = undefined;
      ui.playing = false;
      ui.shown = 0;
    }
    afterChange();
  }, 1000);
}

function download(): void {
  if (ui.playing) return;
  const out = document.createElement("canvas");
  out.width = W;
  out.height = H;
  paint(out.getContext("2d")!, sketch.shapes);
  const a = document.createElement("a");
  a.href = out.toDataURL("image/png");
  a.download = "sketch.png";
  a.click();
}

// Choices: a change is for what is drawn next.
app.addEventListener("change", (e) => {
  const input = e.target as HTMLInputElement;
  if (input.name === "tool") ui.tool = input.value as Tool;
  else if (input.name === "color") ui.color = input.value;
  else if (input.name === "width") ui.width = Number(input.value);
});

undoBtn.addEventListener("click", undo);
redoBtn.addEventListener("click", redo);
clearBtn.addEventListener("click", clear);
playBtn.addEventListener("click", play);
downloadBtn.addEventListener("click", download);

// Drawing
paper.style.touchAction = "none";
paper.addEventListener("pointerdown", (e) => {
  if (ui.playing || e.button !== 0) return;
  finish();
  paper.setPointerCapture(e.pointerId);
  const p = toPaper(e);
  drag = {
    pointerId: e.pointerId,
    tool: ui.tool,
    color: ui.color,
    width: ui.width,
    points: ui.tool === "pen" ? [p] : [p, { ...p }],
  };
  redraw();
});

paper.addEventListener("pointermove", (e) => {
  const d = drag;
  if (!d || e.pointerId !== d.pointerId) return;
  if (e.buttons === 0) {
    // The button was released where we did not see it.
    finish();
    return;
  }
  const p = toPaper(e);
  if (d.tool === "pen") {
    const last = d.points[d.points.length - 1]!;
    if (p.x !== last.x || p.y !== last.y) d.points.push(p);
  } else {
    d.points[1] = p;
  }
  redraw();
});

function endOnPointer(e: PointerEvent): void {
  if (drag && e.pointerId === drag.pointerId) finish();
}
paper.addEventListener("pointerup", endOnPointer);
paper.addEventListener("pointercancel", endOnPointer);
paper.addEventListener("lostpointercapture", endOnPointer);

// Keys
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (drag) {
      cancelDrag();
      redraw();
    }
    return;
  }
  if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey) return;
  const key = e.key.toLowerCase();
  if (key === "z") {
    e.preventDefault();
    undo();
  } else if (key === "y") {
    e.preventDefault();
    redo();
  }
});

sync();
redraw();
