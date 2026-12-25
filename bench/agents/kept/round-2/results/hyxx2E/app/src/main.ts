import { onUpdate, store } from "jods";
import { history } from "jods/history";

type Tool = "pen" | "line" | "rect";
type Color = "#000000" | "#ff0000" | "#0000ff";
type Pt = { x: number; y: number };
type Pen = { kind: "pen"; points: Pt[]; color: Color; width: number };
type Seg = {
  kind: "line" | "rect";
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: Color;
  width: number;
};
type Shape = Pen | Seg;
// The shape being drawn right now. It is not in the store, so it makes no undo steps.
// pts: a pen keeps every point; a line or rectangle keeps [start, current corner].
type Stroke = { pointerId: number; tool: Tool; color: Color; width: number; pts: Pt[] };

const W = 600;
const H = 400;

// Everything that is on the paper. Each write here is one undo step.
const sketch = store({ items: [] as Shape[] });
const hist = history(sketch, { maxEntries: 1000 });

// Settings and play state. Not in the history.
const ui = store({
  tool: "pen" as Tool,
  color: "#000000" as Color,
  width: 2,
  playing: false,
  shown: 0,
});

const app = document.querySelector<HTMLDivElement>("#app")!;
app.innerHTML = `
  <h1>Sketch pad</h1>
  <div class="toolbar">
    <div class="group">
      <label><input type="radio" name="tool" value="pen"> Pen</label>
      <label><input type="radio" name="tool" value="line"> Line</label>
      <label><input type="radio" name="tool" value="rect"> Rectangle</label>
    </div>
    <div class="group">
      <label><input type="radio" name="color" value="#000000"> Black</label>
      <label><input type="radio" name="color" value="#ff0000"> Red</label>
      <label><input type="radio" name="color" value="#0000ff"> Blue</label>
    </div>
    <div class="group">
      <label><input type="radio" name="width" value="2"> Thin</label>
      <label><input type="radio" name="width" value="12"> Thick</label>
    </div>
    <div class="group">
      <button type="button" data-act="undo">Undo</button>
      <button type="button" data-act="redo">Redo</button>
      <button type="button" data-act="clear">Clear</button>
      <button type="button" data-act="play">Play</button>
      <button type="button" data-act="download">Download</button>
    </div>
  </div>
  <canvas id="paper" width="600" height="400" role="img" aria-label="Sketch"></canvas>
`;

const paper = app.querySelector<HTMLCanvasElement>("#paper")!;
const ctx = paper.getContext("2d")!;
const radios = app.querySelectorAll<HTMLInputElement>('input[type="radio"]');
const button = (act: string) =>
  app.querySelector<HTMLButtonElement>(`button[data-act="${act}"]`)!;
const undoBtn = button("undo");
const redoBtn = button("redo");
const clearBtn = button("clear");
const playBtn = button("play");
const downloadBtn = button("download");

let stroke: Stroke | null = null;
// The snapshot that Play is showing. Only read while ui.playing is true.
let playItems: Shape[] = [];

function drawShape(s: Shape) {
  ctx.strokeStyle = s.color;
  ctx.fillStyle = s.color;
  ctx.lineWidth = s.width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  if (s.kind === "pen") {
    const first = s.points[0];
    if (s.points.every((p) => p.x === first.x && p.y === first.y)) {
      // A click without moving: a dot.
      ctx.arc(first.x, first.y, s.width / 2, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    ctx.moveTo(first.x, first.y);
    for (const p of s.points) ctx.lineTo(p.x, p.y);
    ctx.stroke();
  } else if (s.kind === "line") {
    ctx.moveTo(s.x1, s.y1);
    ctx.lineTo(s.x2, s.y2);
    ctx.stroke();
  } else {
    ctx.strokeRect(
      Math.min(s.x1, s.x2),
      Math.min(s.y1, s.y2),
      Math.abs(s.x2 - s.x1),
      Math.abs(s.y2 - s.y1),
    );
  }
}

function toShape(s: Stroke): Shape {
  if (s.tool === "pen") {
    return { kind: "pen", points: s.pts.map((p) => ({ ...p })), color: s.color, width: s.width };
  }
  const a = s.pts[0];
  const b = s.pts[1] ?? a;
  return {
    kind: s.tool === "line" ? "line" : "rect",
    x1: a.x,
    y1: a.y,
    x2: b.x,
    y2: b.y,
    color: s.color,
    width: s.width,
  };
}

// Repaints the paper: white background, the shapes, then the shape in progress.
function paint() {
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);
  const shapes = ui.playing ? playItems.slice(0, ui.shown) : sketch.items;
  for (const s of shapes) drawShape(s);
  if (stroke) drawShape(toShape(stroke));
}

// Brings the paper, the radio buttons and the buttons in line with the state.
function refresh() {
  paint();
  for (const r of radios) {
    if (r.name === "tool") r.checked = r.value === ui.tool;
    else if (r.name === "color") r.checked = r.value === ui.color;
    else r.checked = Number(r.value) === ui.width;
  }
  undoBtn.disabled = ui.playing || !hist.canUndo;
  redoBtn.disabled = ui.playing || !hist.canRedo;
  clearBtn.disabled = ui.playing;
  playBtn.disabled = ui.playing;
  downloadBtn.disabled = ui.playing;
}

function toPaper(e: PointerEvent): Pt {
  const r = paper.getBoundingClientRect();
  return {
    x: (e.clientX - r.left) * (W / r.width),
    y: (e.clientY - r.top) * (H / r.height),
  };
}

function extend(s: Stroke, p: Pt) {
  if (s.tool === "pen") s.pts.push(p);
  else s.pts = [s.pts[0], p];
}

function stopListening() {
  window.removeEventListener("pointermove", onMove);
  window.removeEventListener("pointerup", onUp);
  window.removeEventListener("pointercancel", onUp);
}

function onMove(e: PointerEvent) {
  if (!stroke || e.pointerId !== stroke.pointerId) return;
  extend(stroke, toPaper(e));
  paint();
}

function onUp(e: PointerEvent) {
  if (!stroke || e.pointerId !== stroke.pointerId) return;
  extend(stroke, toPaper(e));
  finish();
}

// Ends the shape in progress and keeps it. A line or rectangle without any movement is not kept.
function finish() {
  const s = stroke;
  stroke = null;
  stopListening();
  if (s) {
    const moved =
      s.tool === "pen" ||
      s.pts[0].x !== s.pts[s.pts.length - 1].x ||
      s.pts[0].y !== s.pts[s.pts.length - 1].y;
    if (moved) sketch.items.push(toShape(s));
  }
  refresh();
}

paper.addEventListener("pointerdown", (e) => {
  if (e.button !== 0 || stroke || ui.playing) return;
  e.preventDefault();
  const p = toPaper(e);
  stroke = {
    pointerId: e.pointerId,
    tool: ui.tool,
    color: ui.color,
    width: ui.width,
    pts: ui.tool === "pen" ? [p] : [p, p],
  };
  // Keep receiving the mouse when it leaves the paper or the window.
  try {
    paper.setPointerCapture(e.pointerId);
  } catch {
    // Without capture, the window listeners still get the moves inside the window.
  }
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onUp);
  paint();
});

// The capture ended without a pointerup we saw: finish with the last known point.
paper.addEventListener("lostpointercapture", (e) => {
  if (stroke && e.pointerId === stroke.pointerId) finish();
});

function undo() {
  if (stroke || ui.playing) return;
  hist.undo();
  refresh();
}

function redo() {
  if (stroke || ui.playing) return;
  hist.redo();
  refresh();
}

function clear() {
  if (stroke || ui.playing || sketch.items.length === 0) return;
  sketch.items = [];
  refresh();
}

// Shows the sketch one shape per second. Nothing can change the sketch meanwhile.
function play() {
  if (stroke || ui.playing) return;
  const snapshot: Shape[] = JSON.parse(JSON.stringify(sketch.items));
  if (snapshot.length === 0) return;
  playItems = snapshot;
  ui.shown = 0;
  ui.playing = true;
  refresh();
  snapshot.forEach((_, i) => {
    setTimeout(() => {
      ui.shown = i + 1;
      if (i + 1 === snapshot.length) ui.playing = false;
      refresh();
    }, (i + 1) * 1000);
  });
}

function download() {
  if (ui.playing) return;
  paper.toBlob((blob) => {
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

const actions: Record<string, () => void> = {
  undo,
  redo,
  clear,
  play,
  download,
};

app.addEventListener("click", (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-act]");
  if (!b || b.disabled) return;
  actions[b.dataset.act!]?.();
});

app.addEventListener("change", (e) => {
  const t = e.target as HTMLInputElement;
  if (t.name === "tool") ui.tool = t.value as Tool;
  else if (t.name === "color") ui.color = t.value as Color;
  else if (t.name === "width") ui.width = Number(t.value);
  refresh();
});

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    // Give up the shape in progress. It is gone.
    if (stroke) {
      stroke = null;
      stopListening();
      refresh();
    }
    return;
  }
  if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey) {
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

onUpdate(sketch, refresh);
onUpdate(ui, refresh);
refresh();
