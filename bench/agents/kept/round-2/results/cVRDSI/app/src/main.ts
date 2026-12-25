import { store } from "jods";
import { history } from "jods/history";

type Point = { x: number; y: number };
type Tool = "pen" | "line" | "rect";
// One pen stroke (or dot), one line, or one rectangle. Points are never changed once committed.
// For "line" and "rect", points[0] is where the button was pressed and points[1] where it is now.
type Item = { tool: Tool; color: string; width: number; points: Point[] };

const W = 600;
const H = 400;

// What is on the paper. Every write to `sketch.items` is one undo step.
const sketch = store({ items: [] as Item[] });
const steps = history(sketch, { maxEntries: 10000 });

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
  <button type="button" id="undo">Undo</button>
  <button type="button" id="redo">Redo</button>
  <button type="button" id="clear">Clear</button>
  <button type="button" id="play">Play</button>
  <button type="button" id="download">Download</button>
</div>
<canvas id="paper" role="img" aria-label="Sketch" width="${W}" height="${H}"></canvas>
`;

const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const canvas = $<HTMLCanvasElement>("#paper");
const ctx = canvas.getContext("2d")!;
const undoBtn = $<HTMLButtonElement>("#undo");
const redoBtn = $<HTMLButtonElement>("#redo");
const clearBtn = $<HTMLButtonElement>("#clear");
const playBtn = $<HTMLButtonElement>("#play");
const downloadBtn = $<HTMLButtonElement>("#download");

// Choices for what is drawn next. They are read when a stroke starts.
let tool: Tool = "pen";
let color = "#000000";
let width = 2;

// The stroke or shape being drawn. It is not in the sketch until the button is released.
let current: Item | null = null;
let drawingPointer: number | null = null;

// Playback: the items shown so far from a copy of the sketch.
let playing = false;
let playList: Item[] = [];
let playCount = 0;
let playTimer: number | undefined;

for (const r of document.querySelectorAll<HTMLInputElement>('input[name="tool"]')) {
  r.addEventListener("change", () => { tool = r.value as Tool; });
}
for (const r of document.querySelectorAll<HTMLInputElement>('input[name="color"]')) {
  r.addEventListener("change", () => { color = r.value; });
}
for (const r of document.querySelectorAll<HTMLInputElement>('input[name="width"]')) {
  r.addEventListener("change", () => { width = Number(r.value); });
}

function toPaper(e: PointerEvent): Point {
  const r = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - r.left) * (W / r.width),
    y: (e.clientY - r.top) * (H / r.height),
  };
}

function drawItem(c: CanvasRenderingContext2D, item: Item) {
  const [a, b] = item.points;
  c.strokeStyle = item.color;
  c.fillStyle = item.color;
  c.lineWidth = item.width;
  c.lineCap = "round";
  c.lineJoin = "round";
  if (item.tool === "pen") {
    if (item.points.length === 1) {
      c.beginPath();
      c.arc(a.x, a.y, item.width / 2, 0, Math.PI * 2);
      c.fill();
      return;
    }
    c.beginPath();
    c.moveTo(a.x, a.y);
    for (const p of item.points.slice(1)) c.lineTo(p.x, p.y);
    c.stroke();
  } else if (item.tool === "line") {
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

function paintOn(c: CanvasRenderingContext2D, items: readonly Item[], extra: Item | null) {
  c.fillStyle = "#ffffff";
  c.fillRect(0, 0, W, H);
  for (const item of items) drawItem(c, item);
  if (extra) drawItem(c, extra);
}

function paint() {
  paintOn(ctx, playing ? playList.slice(0, playCount) : sketch.items, current);
}

function update() {
  paint();
  undoBtn.disabled = playing || !steps.canUndo;
  redoBtn.disabled = playing || !steps.canRedo;
  clearBtn.disabled = playing;
  playBtn.disabled = playing;
  downloadBtn.disabled = playing;
}

function releaseCapture() {
  if (drawingPointer !== null && canvas.hasPointerCapture(drawingPointer)) {
    canvas.releasePointerCapture(drawingPointer);
  }
  drawingPointer = null;
}

// Gives up what is being drawn. Nothing is added to the sketch.
function cancelDrawing() {
  releaseCapture();
  current = null;
}

// Ends what is being drawn and adds it to the sketch as one step.
function finishDrawing() {
  const item = current;
  releaseCapture();
  current = null;
  if (item) {
    const [a, b] = item.points;
    const empty = item.tool !== "pen" && a.x === b.x && a.y === b.y;
    if (!empty) sketch.items = [...sketch.items, item];
  }
  update();
}

canvas.addEventListener("pointerdown", (e) => {
  if (e.button !== 0 || playing) return;
  e.preventDefault();
  if (current) finishDrawing();
  const p = toPaper(e);
  current = { tool, color, width, points: tool === "pen" ? [p] : [p, p] };
  drawingPointer = e.pointerId;
  canvas.setPointerCapture(e.pointerId);
  paint();
});

// The pointer is captured, so moves and the release still come here when the mouse is outside the paper.
canvas.addEventListener("pointermove", (e) => {
  if (!current || e.pointerId !== drawingPointer) return;
  const p = toPaper(e);
  if (current.tool === "pen") {
    const last = current.points[current.points.length - 1];
    if (last.x !== p.x || last.y !== p.y) current.points.push(p);
  } else {
    current.points[1] = p;
  }
  paint();
});

canvas.addEventListener("pointerup", (e) => {
  if (e.pointerId === drawingPointer) finishDrawing();
});
canvas.addEventListener("pointercancel", (e) => {
  if (e.pointerId === drawingPointer) finishDrawing();
});
canvas.addEventListener("lostpointercapture", (e) => {
  if (e.pointerId === drawingPointer) finishDrawing();
});

function undo() {
  if (playing || !steps.canUndo) return;
  steps.undo();
  update();
}

function redo() {
  if (playing || !steps.canRedo) return;
  steps.redo();
  update();
}

function clear() {
  if (playing || sketch.items.length === 0) return;
  sketch.items = [];
  update();
}

function play() {
  if (playing || sketch.items.length === 0) return;
  cancelDrawing();
  playList = sketch.items;
  playCount = 0;
  playing = true;
  update();

  // The first item after one second, then one more each second.
  // Items are not changed while playing, so playList stays the sketch.
  const step = () => {
    playCount++;
    if (playCount >= playList.length) {
      playing = false;
      playCount = 0;
      playTimer = undefined;
      update();
    } else {
      update();
      playTimer = window.setTimeout(step, 1000);
    }
  };
  playTimer = window.setTimeout(step, 1000);
}

function download() {
  if (playing) return;
  const out = document.createElement("canvas");
  out.width = W;
  out.height = H;
  paintOn(out.getContext("2d")!, sketch.items, current);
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
}

undoBtn.addEventListener("click", undo);
redoBtn.addEventListener("click", redo);
clearBtn.addEventListener("click", clear);
playBtn.addEventListener("click", play);
downloadBtn.addEventListener("click", download);

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (current) {
      cancelDrawing();
      update();
    }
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

update();
