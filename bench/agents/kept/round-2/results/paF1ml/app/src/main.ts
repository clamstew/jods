import { store } from "jods";
import { history } from "jods/history";

type Kind = "pen" | "line" | "rect";
type Pt = { x: number; y: number };
type Item = { kind: Kind; color: string; width: number; points: Pt[] };

const W = 600;
const H = 400;

// The paper. Items are never changed after they are added; each change replaces the array,
// so every change is one undo step.
const doc = store({ items: [] as Item[] });
const steps = history(doc, { maxEntries: 100000 });

// Choices and the play state. Changing these is not an undo step.
const ui = store({
  tool: "pen" as Kind,
  color: "#000000",
  width: 2,
  playing: false,
  shown: 0,
});

// The shape being drawn right now. It is not in the store until the button is released.
let preview: Item | null = null;
let timer = 0;

document.querySelector("#app")!.innerHTML = `
  <h1>Sketch pad</h1>
  <div id="controls">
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
  <canvas id="sketch" role="img" aria-label="Sketch" width="${W}" height="${H}"></canvas>
  <div class="actions">
    <button id="undo">Undo</button>
    <button id="redo">Redo</button>
    <button id="clear">Clear</button>
    <button id="play">Play</button>
    <button id="download">Download</button>
  </div>
`;

function $<T extends Element>(selector: string): T {
  const found = document.querySelector<T>(selector);
  if (!found) throw new Error(`Missing ${selector}`);
  return found;
}

const canvas = $<HTMLCanvasElement>("#sketch");
const ctx = canvas.getContext("2d")!;
const undoBtn = $<HTMLButtonElement>("#undo");
const redoBtn = $<HTMLButtonElement>("#redo");
const clearBtn = $<HTMLButtonElement>("#clear");
const playBtn = $<HTMLButtonElement>("#play");
const downloadBtn = $<HTMLButtonElement>("#download");

function drawItem(c: CanvasRenderingContext2D, it: Item): void {
  c.strokeStyle = it.color;
  c.fillStyle = it.color;
  c.lineWidth = it.width;
  c.lineCap = "round";
  c.lineJoin = "round";
  const [a, b] = it.points;
  if (it.kind === "pen") {
    if (it.points.length === 1) {
      c.beginPath();
      c.arc(a.x, a.y, it.width / 2, 0, Math.PI * 2);
      c.fill();
      return;
    }
    c.beginPath();
    c.moveTo(a.x, a.y);
    for (let i = 1; i < it.points.length; i++) {
      c.lineTo(it.points[i].x, it.points[i].y);
    }
    c.stroke();
  } else if (it.kind === "line") {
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

function paint(c: CanvasRenderingContext2D, items: Item[], count: number): void {
  c.fillStyle = "#ffffff";
  c.fillRect(0, 0, W, H);
  for (let i = 0; i < count && i < items.length; i++) {
    drawItem(c, items[i]);
  }
}

function refresh(): void {
  const busy = ui.playing || preview !== null;
  const empty = doc.items.length === 0;
  undoBtn.disabled = busy || !steps.canUndo;
  redoBtn.disabled = busy || !steps.canRedo;
  clearBtn.disabled = busy || empty;
  playBtn.disabled = busy || empty;
  downloadBtn.disabled = busy;
  paint(ctx, doc.items, ui.playing ? ui.shown : doc.items.length);
  if (preview) drawItem(ctx, preview);
}

function toPaper(e: PointerEvent): Pt {
  const r = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - r.left) * (W / r.width),
    y: (e.clientY - r.top) * (H / r.height),
  };
}

// Adds the shape being drawn to the paper. A line or rectangle with no movement adds nothing.
function finish(): void {
  const p = preview;
  if (!p) return;
  preview = null;
  if (p.kind === "pen" || p.points[0].x !== p.points[1].x || p.points[0].y !== p.points[1].y) {
    doc.items = [...doc.items, p];
  }
  refresh();
}

canvas.addEventListener("pointerdown", (e) => {
  if (e.button !== 0 || ui.playing || preview) return;
  e.preventDefault();
  canvas.setPointerCapture(e.pointerId);
  const p = toPaper(e);
  preview = {
    kind: ui.tool,
    color: ui.color,
    width: ui.width,
    points: ui.tool === "pen" ? [p] : [p, p],
  };
  refresh();
});

canvas.addEventListener("pointermove", (e) => {
  if (!preview) return;
  if ((e.buttons & 1) === 0) {
    // The button was released where we did not see it.
    finish();
    return;
  }
  const p = toPaper(e);
  if (preview.kind === "pen") {
    const pts = preview.points;
    const last = pts[pts.length - 1];
    if (last.x !== p.x || last.y !== p.y) pts.push(p);
  } else {
    preview.points[1] = p;
  }
  refresh();
});

canvas.addEventListener("pointerup", finish);
canvas.addEventListener("pointercancel", finish);
canvas.addEventListener("lostpointercapture", finish);

function undo(): void {
  if (ui.playing || preview || !steps.canUndo) return;
  steps.undo();
  refresh();
}

function redo(): void {
  if (ui.playing || preview || !steps.canRedo) return;
  steps.redo();
  refresh();
}

function clear(): void {
  if (ui.playing || preview || doc.items.length === 0) return;
  doc.items = [];
  refresh();
}

// One more item each second. The paper only shows more of the same items, nothing is written.
function play(): void {
  const total = doc.items.length;
  if (ui.playing || preview || total === 0) return;
  ui.shown = 0;
  ui.playing = true;
  timer = window.setInterval(() => {
    ui.shown += 1;
    if (ui.shown >= total) {
      window.clearInterval(timer);
      ui.shown = total;
      ui.playing = false;
    }
  }, 1000);
}

function download(): void {
  if (ui.playing || preview) return;
  const off = document.createElement("canvas");
  off.width = W;
  off.height = H;
  paint(off.getContext("2d")!, doc.items, doc.items.length);
  off.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "sketch.png";
    document.body.append(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, "image/png");
}

undoBtn.addEventListener("click", undo);
redoBtn.addEventListener("click", redo);
clearBtn.addEventListener("click", clear);
playBtn.addEventListener("click", play);
downloadBtn.addEventListener("click", download);

document.querySelector("#controls")!.addEventListener("change", (e) => {
  const t = e.target as HTMLInputElement;
  if (t.name === "tool") ui.tool = t.value as Kind;
  else if (t.name === "color") ui.color = t.value;
  else if (t.name === "width") ui.width = Number(t.value);
});

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (preview) {
      preview = null;
      refresh();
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

ui.subscribe(refresh);
