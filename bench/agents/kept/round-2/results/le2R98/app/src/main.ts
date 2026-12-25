import { store } from "jods";

// ---- Types -------------------------------------------------------------

type Tool = "pen" | "line" | "rectangle";
type Color = "#000000" | "#ff0000" | "#0000ff";
type Pt = { x: number; y: number };
type Item =
  | { kind: "pen"; points: Pt[]; color: Color; width: number }
  | { kind: "line"; from: Pt; to: Pt; color: Color; width: number }
  | { kind: "rectangle"; from: Pt; to: Pt; color: Color; width: number };

const W = 600;
const H = 400;

// ---- Page ----------------------------------------------------------------

document.querySelector<HTMLDivElement>("#app")!.innerHTML = `
  <h1>Sketch pad</h1>
  <div class="bar">
    <fieldset>
      <legend>Tool</legend>
      <label><input type="radio" name="tool" value="pen" checked /> Pen</label>
      <label><input type="radio" name="tool" value="line" /> Line</label>
      <label><input type="radio" name="tool" value="rectangle" /> Rectangle</label>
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
    <button type="button" id="undo" disabled>Undo</button>
    <button type="button" id="redo" disabled>Redo</button>
    <button type="button" id="clear">Clear</button>
    <button type="button" id="play">Play</button>
    <button type="button" id="download">Download</button>
  </div>
  <canvas id="paper" role="img" aria-label="Sketch" width="${W}" height="${H}"></canvas>
`;

const canvas = document.querySelector<HTMLCanvasElement>("#paper")!;
const ctx = canvas.getContext("2d")!;
const undoBtn = document.querySelector<HTMLButtonElement>("#undo")!;
const redoBtn = document.querySelector<HTMLButtonElement>("#redo")!;
const clearBtn = document.querySelector<HTMLButtonElement>("#clear")!;
const playBtn = document.querySelector<HTMLButtonElement>("#play")!;
const downloadBtn = document.querySelector<HTMLButtonElement>("#download")!;

// ---- State -----------------------------------------------------------------

// Small UI state lives in a jods store; the sketch itself is plain data below.
const ui = store({
  tool: "pen" as Tool,
  color: "#000000" as Color,
  width: 2,
  playing: false,
  canUndo: false,
  canRedo: false,
});

// Finished items, in drawing order. Arrays are never changed in place, so
// keeping old ones in `past` and `future` is safe.
let items: Item[] = [];
let past: Item[][] = [];
let future: Item[][] = [];

// The item being drawn right now (not yet in `items`, not in history).
let draft: Item | null = null;
let drawing = false;
let drawingPointerId = -1;

// ---- Drawing ---------------------------------------------------------------

function drawItem(it: Item): void {
  ctx.strokeStyle = it.color;
  ctx.fillStyle = it.color;
  ctx.lineWidth = it.width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (it.kind === "pen") {
    if (it.points.length === 1) {
      const p = it.points[0];
      ctx.beginPath();
      ctx.arc(p.x, p.y, it.width / 2, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    ctx.beginPath();
    ctx.moveTo(it.points[0].x, it.points[0].y);
    for (let i = 1; i < it.points.length; i++) {
      ctx.lineTo(it.points[i].x, it.points[i].y);
    }
    ctx.stroke();
  } else if (it.kind === "line") {
    ctx.beginPath();
    ctx.moveTo(it.from.x, it.from.y);
    ctx.lineTo(it.to.x, it.to.y);
    ctx.stroke();
  } else {
    const x = Math.min(it.from.x, it.to.x);
    const y = Math.min(it.from.y, it.to.y);
    const w = Math.abs(it.to.x - it.from.x);
    const h = Math.abs(it.to.y - it.from.y);
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.stroke();
  }
}

function redraw(): void {
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);
  for (const it of items) drawItem(it);
  if (draft) drawItem(draft);
}

function updateControls(): void {
  undoBtn.disabled = ui.playing || !ui.canUndo;
  redoBtn.disabled = ui.playing || !ui.canRedo;
  clearBtn.disabled = ui.playing;
  playBtn.disabled = ui.playing;
  downloadBtn.disabled = ui.playing;
}
ui.subscribe(updateControls);

// Call after `items`, `past` or `future` changed.
function changed(): void {
  ui.canUndo = past.length > 0;
  ui.canRedo = future.length > 0;
  redraw();
}

// Make `next` the new sketch, as one undo step.
function commit(next: Item[]): void {
  past.push(items);
  items = next;
  future = [];
  changed();
}

function undo(): void {
  if (ui.playing || past.length === 0) return;
  future.push(items);
  items = past.pop()!;
  changed();
}

function redo(): void {
  if (ui.playing || future.length === 0) return;
  past.push(items);
  items = future.pop()!;
  changed();
}

function clearPaper(): void {
  if (ui.playing || items.length === 0) return;
  commit([]);
}

// ---- Mouse -------------------------------------------------------------------

function toPaper(e: PointerEvent): Pt {
  const r = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - r.left) * canvas.width) / r.width,
    y: ((e.clientY - r.top) * canvas.height) / r.height,
  };
}

function cancelDraft(): void {
  drawing = false;
  draft = null;
  drawingPointerId = -1;
  redraw();
}

// The stroke ends: keep it if it is something, drop it if it is an empty line or rectangle.
function finishDraft(): void {
  if (!drawing || !draft) return;
  const d = draft;
  drawing = false;
  draft = null;
  drawingPointerId = -1;
  if (d.kind !== "pen" && d.from.x === d.to.x && d.from.y === d.to.y) {
    redraw();
    return;
  }
  commit([...items, d]);
}

canvas.addEventListener("pointerdown", (e) => {
  if (e.button !== 0 || ui.playing || drawing) return;
  e.preventDefault();
  const p = toPaper(e);
  const color = ui.color;
  const width = ui.width;
  const tool = ui.tool;
  if (tool === "pen") {
    draft = { kind: "pen", points: [p], color, width };
  } else if (tool === "line") {
    draft = { kind: "line", from: p, to: p, color, width };
  } else {
    draft = { kind: "rectangle", from: p, to: p, color, width };
  }
  drawing = true;
  drawingPointerId = e.pointerId;
  redraw();
});

// Listening on the window means a stroke goes on when the mouse leaves
// the paper and comes back, and it ends when the button is released anywhere.
window.addEventListener("pointermove", (e) => {
  if (!drawing || !draft || e.pointerId !== drawingPointerId) return;
  if (e.buttons === 0) {
    // The button was released where we did not see it.
    finishDraft();
    return;
  }
  const p = toPaper(e);
  if (draft.kind === "pen") {
    const last = draft.points[draft.points.length - 1];
    if (last.x !== p.x || last.y !== p.y) draft.points.push(p);
  } else {
    draft.to = p;
  }
  redraw();
});

window.addEventListener("pointerup", (e) => {
  if (e.pointerId === drawingPointerId) finishDraft();
});
window.addEventListener("pointercancel", (e) => {
  if (e.pointerId === drawingPointerId) finishDraft();
});

// ---- Keyboard ----------------------------------------------------------------

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (drawing) cancelDraft();
    return;
  }
  const key = e.key.toLowerCase();
  if (e.ctrlKey && !e.shiftKey && !e.altKey && key === "z") {
    e.preventDefault();
    undo();
  } else if (e.ctrlKey && !e.shiftKey && !e.altKey && key === "y") {
    e.preventDefault();
    redo();
  }
});

// ---- Controls ----------------------------------------------------------------

document.querySelectorAll<HTMLInputElement>('input[name="tool"]').forEach((r) => {
  r.addEventListener("change", () => {
    if (r.checked) ui.tool = r.value as Tool;
  });
});
document.querySelectorAll<HTMLInputElement>('input[name="color"]').forEach((r) => {
  r.addEventListener("change", () => {
    if (r.checked) ui.color = r.value as Color;
  });
});
document.querySelectorAll<HTMLInputElement>('input[name="width"]').forEach((r) => {
  r.addEventListener("change", () => {
    if (r.checked) ui.width = Number(r.value);
  });
});

undoBtn.addEventListener("click", undo);
redoBtn.addEventListener("click", redo);
clearBtn.addEventListener("click", clearPaper);

// Play: empty the paper, then add one item per second in drawing order.
// The last step, at n seconds, is the finished sketch.
function play(): void {
  if (ui.playing || drawing || items.length === 0) return;
  const full = items;
  const n = full.length;
  ui.playing = true;
  items = [];
  changed();
  for (let i = 1; i < n; i++) {
    window.setTimeout(() => {
      items = full.slice(0, i);
      redraw();
    }, i * 1000);
  }
  window.setTimeout(() => {
    items = full;
    ui.playing = false;
    changed();
  }, n * 1000);
}
playBtn.addEventListener("click", play);

downloadBtn.addEventListener("click", () => {
  const a = document.createElement("a");
  a.href = canvas.toDataURL("image/png");
  a.download = "sketch.png";
  a.click();
});

// Start: the paper is white and the buttons show the right state.
changed();
