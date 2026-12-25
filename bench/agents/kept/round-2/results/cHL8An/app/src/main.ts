import { store } from "jods";
import { history } from "jods/history";

type Tool = "pen" | "line" | "rect";
type Pt = { x: number; y: number };
// Pen: all points. Line and rectangle: points[0] is where the button was pressed, points[1] where it is now.
type Shape = { tool: Tool; color: string; width: number; points: Pt[] };

const W = 600;
const H = 400;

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
  <div class="toolbar">
    <button type="button" id="undo">Undo</button>
    <button type="button" id="redo">Redo</button>
    <button type="button" id="clear">Clear</button>
    <button type="button" id="play">Play</button>
    <button type="button" id="download">Download</button>
  </div>
  <canvas id="paper" role="img" aria-label="Sketch" width="600" height="400"></canvas>
`;

const canvas = document.querySelector<HTMLCanvasElement>("#paper")!;
const ctx = canvas.getContext("2d")!;
const undoBtn = document.querySelector<HTMLButtonElement>("#undo")!;
const redoBtn = document.querySelector<HTMLButtonElement>("#redo")!;
const clearBtn = document.querySelector<HTMLButtonElement>("#clear")!;
const playBtn = document.querySelector<HTMLButtonElement>("#play")!;
const downloadBtn = document.querySelector<HTMLButtonElement>("#download")!;
const toolRadios = document.querySelectorAll<HTMLInputElement>('input[name="tool"]');
const colorRadios = document.querySelectorAll<HTMLInputElement>('input[name="color"]');
const widthRadios = document.querySelectorAll<HTMLInputElement>('input[name="width"]');

// The finished sketch: every write is one undo step.
const doc = store({ shapes: [] as Shape[] });
const hist = history(doc);

// Current choices and playback state. Not part of the undo history.
const ui = store({ tool: "pen" as Tool, color: "#000000", width: 2, playing: false });

// The shape being drawn right now. It is not in the store until the button is released.
let draft: Shape | null = null;
// During playback: the part of the sketch shown so far. Null otherwise.
let view: Shape[] | null = null;
let timer: number | undefined;

function paint(s: Shape) {
  ctx.strokeStyle = s.color;
  ctx.fillStyle = s.color;
  ctx.lineWidth = s.width;
  const a = s.points[0];
  const b = s.points[1];
  if (s.tool === "pen") {
    if (s.points.length === 1) {
      // A click without moving: a dot.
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
    ctx.strokeRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y));
  }
}

function draw(shapes: readonly Shape[], extra: Shape | null) {
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const s of shapes) paint(s);
  if (extra) paint(extra);
}

function sync() {
  draw(view ?? doc.shapes, draft);
  undoBtn.disabled = ui.playing || !hist.canUndo;
  redoBtn.disabled = ui.playing || !hist.canRedo;
  clearBtn.disabled = ui.playing;
  playBtn.disabled = ui.playing;
  downloadBtn.disabled = ui.playing;
  for (const r of toolRadios) r.checked = r.value === ui.tool;
  for (const r of colorRadios) r.checked = r.value === ui.color;
  for (const r of widthRadios) r.checked = Number(r.value) === ui.width;
}

// Paper coordinates from the mouse position. Works also when the page is scrolled.
function toPaper(e: MouseEvent): Pt {
  const r = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - r.left) * (canvas.width / r.width),
    y: (e.clientY - r.top) * (canvas.height / r.height),
  };
}

// Ends the drawing and keeps it, unless it is an empty line or rectangle.
function finish() {
  if (!draft) return;
  const s = draft;
  draft = null;
  if (s.tool !== "pen" && s.points[0].x === s.points[1].x && s.points[0].y === s.points[1].y) {
    sync();
    return;
  }
  doc.shapes.push(s);
  hist.flush(); // this drawing is one undo step on its own
  sync();
}

canvas.addEventListener("mousedown", (e) => {
  if (e.button !== 0 || ui.playing) return;
  e.preventDefault();
  finish(); // a release that was missed before counts as the end of that drawing
  const p = toPaper(e);
  draft = {
    tool: ui.tool,
    color: ui.color,
    width: ui.width,
    points: ui.tool === "pen" ? [p] : [p, { x: p.x, y: p.y }],
  };
  sync();
});

// Window, not canvas: drawing goes on when the mouse leaves the paper, and ends when it is released anywhere.
window.addEventListener("mousemove", (e) => {
  if (!draft) return;
  const p = toPaper(e);
  if (draft.tool === "pen") {
    const last = draft.points[draft.points.length - 1];
    if (p.x !== last.x || p.y !== last.y) draft.points.push(p);
  } else {
    draft.points[1] = p;
  }
  sync();
});

window.addEventListener("mouseup", (e) => {
  if (e.button !== 0) return;
  finish();
});

function undo() {
  if (draft || ui.playing || !hist.canUndo) return;
  hist.flush();
  hist.undo();
  sync();
}

function redo() {
  if (draft || ui.playing || !hist.canRedo) return;
  hist.flush();
  hist.redo();
  sync();
}

function clear() {
  if (draft || ui.playing || doc.shapes.length === 0) return;
  doc.shapes = [];
  hist.flush();
  sync();
}

function stopPlay() {
  clearInterval(timer);
  timer = undefined;
  view = null;
  ui.playing = false;
  sync();
}

function play() {
  if (draft || ui.playing) return;
  const snapshot = [...doc.shapes];
  if (snapshot.length === 0) return;
  ui.playing = true;
  view = [];
  sync();
  let shown = 0;
  timer = window.setInterval(() => {
    shown++;
    view = snapshot.slice(0, shown);
    if (shown >= snapshot.length) {
      stopPlay();
    } else {
      sync();
    }
  }, 1000);
}

function download() {
  if (ui.playing) return;
  const a = document.createElement("a");
  a.href = canvas.toDataURL("image/png");
  a.download = "sketch.png";
  document.body.append(a);
  a.click();
  a.remove();
}

undoBtn.addEventListener("click", undo);
redoBtn.addEventListener("click", redo);
clearBtn.addEventListener("click", clear);
playBtn.addEventListener("click", play);
downloadBtn.addEventListener("click", download);

toolRadios.forEach((r) => r.addEventListener("change", () => { ui.tool = r.value as Tool; }));
colorRadios.forEach((r) => r.addEventListener("change", () => { ui.color = r.value; }));
widthRadios.forEach((r) => r.addEventListener("change", () => { ui.width = Number(r.value); }));

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (draft) {
      draft = null; // gives up what is being drawn
      sync();
    }
    return;
  }
  if (e.ctrlKey && !e.shiftKey && !e.altKey) {
    const key = e.key.toLowerCase();
    if (key === "z") {
      e.preventDefault();
      undo();
    } else if (key === "y") {
      e.preventDefault();
      redo();
    }
  }
});

doc.subscribe(sync);
ui.subscribe(sync);
sync();
