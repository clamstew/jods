import { store } from "jods";
import { history } from "jods/history";

// ---------- Types ----------

type Pt = { x: number; y: number };
type Tool = "pen" | "line" | "rect";

type Item =
  | { kind: "pen"; color: string; width: number; points: Pt[] }
  | { kind: "line"; color: string; width: number; x1: number; y1: number; x2: number; y2: number }
  | { kind: "rect"; color: string; width: number; x1: number; y1: number; x2: number; y2: number };

// ---------- Page markup ----------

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

const canvas = document.querySelector<HTMLCanvasElement>("#paper")!;
const ctx = canvas.getContext("2d")!;
const undoBtn = document.querySelector<HTMLButtonElement>("#undo")!;
const redoBtn = document.querySelector<HTMLButtonElement>("#redo")!;
const clearBtn = document.querySelector<HTMLButtonElement>("#clear")!;
const playBtn = document.querySelector<HTMLButtonElement>("#play")!;
const downloadBtn = document.querySelector<HTMLButtonElement>("#download")!;

// ---------- State ----------

// The sketch. Its writes are the undo steps.
const doc = store({ items: [] as Item[] });
const hist = history(doc, { maxEntries: 10000 });

// Tool choices and playback. Not in the undo history.
const ui = store({
  tool: "pen" as Tool,
  color: "#000000",
  width: 2,
  playing: false,
  shown: 0, // while playing: how many items are on the paper
});

// What is being drawn right now. Not in the store, so it makes no undo step.
let draft: Item | null = null;

// ---------- Painting ----------

function drawItem(c: CanvasRenderingContext2D, it: Item): void {
  c.strokeStyle = it.color;
  c.fillStyle = it.color;
  c.lineWidth = it.width;
  c.lineCap = "round";
  c.lineJoin = "round";
  if (it.kind === "pen") {
    if (it.points.length === 1) {
      const p = it.points[0];
      c.beginPath();
      c.arc(p.x, p.y, it.width / 2, 0, Math.PI * 2);
      c.fill();
      return;
    }
    c.beginPath();
    c.moveTo(it.points[0].x, it.points[0].y);
    for (let i = 1; i < it.points.length; i++) {
      c.lineTo(it.points[i].x, it.points[i].y);
    }
    c.stroke();
  } else if (it.kind === "line") {
    c.beginPath();
    c.moveTo(it.x1, it.y1);
    c.lineTo(it.x2, it.y2);
    c.stroke();
  } else {
    c.strokeRect(
      Math.min(it.x1, it.x2),
      Math.min(it.y1, it.y2),
      Math.abs(it.x2 - it.x1),
      Math.abs(it.y2 - it.y1),
    );
  }
}

function paint(c: CanvasRenderingContext2D, items: Item[]): void {
  c.fillStyle = "#ffffff";
  c.fillRect(0, 0, W, H);
  for (const it of items) drawItem(c, it);
}

function redraw(): void {
  const visible = ui.playing ? doc.items.slice(0, ui.shown) : doc.items;
  paint(ctx, visible);
  if (draft && !ui.playing) drawItem(ctx, draft);
}

// Redraw and set which buttons are enabled. Called after every action.
function refresh(): void {
  redraw();
  const busy = ui.playing;
  undoBtn.disabled = busy || !hist.canUndo;
  redoBtn.disabled = busy || !hist.canRedo;
  clearBtn.disabled = busy;
  playBtn.disabled = busy;
  downloadBtn.disabled = busy;
}

// ---------- Drawing with the mouse ----------

// Mouse position in paper pixels, also when the page is scrolled or the canvas is scaled.
function toPaper(e: PointerEvent): Pt {
  const r = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - r.left) * (W / r.width),
    y: (e.clientY - r.top) * (H / r.height),
  };
}

canvas.addEventListener("pointerdown", (e) => {
  if (e.button !== 0 || ui.playing) return;
  e.preventDefault();
  // A new press means an earlier release was missed: end that drawing first.
  finishDraft();
  const p = toPaper(e);
  const color = ui.color;
  const width = ui.width;
  if (ui.tool === "pen") {
    draft = { kind: "pen", color, width, points: [p] };
  } else {
    draft = { kind: ui.tool, color, width, x1: p.x, y1: p.y, x2: p.x, y2: p.y };
  }
  refresh();
});

// Listening on the window: drawing goes on when the mouse leaves the paper,
// and the button can be released outside of it.
window.addEventListener("pointermove", (e) => {
  if (!draft) return;
  // A mouse that moves with no button down: the release was missed.
  if (e.pointerType === "mouse" && e.buttons === 0) {
    finishDraft();
    return;
  }
  const p = toPaper(e);
  if (draft.kind === "pen") {
    const last = draft.points[draft.points.length - 1];
    if (last.x !== p.x || last.y !== p.y) draft.points.push(p);
  } else {
    draft.x2 = p.x;
    draft.y2 = p.y;
  }
  refresh();
});

// Ends the drawing and puts it on the paper as one step.
// (Declared as a function, so it can be used above its definition.)
function finishDraft(): void {
  if (!draft) return;
  const d = draft;
  draft = null;
  if (d.kind === "pen") {
    doc.items.push({ ...d, points: d.points.map((p) => ({ x: p.x, y: p.y })) });
  } else if (d.x1 !== d.x2 || d.y1 !== d.y2) {
    // A line or rectangle without movement is nothing to draw.
    doc.items.push({ ...d });
  }
  refresh();
}

window.addEventListener("pointerup", finishDraft);
window.addEventListener("pointercancel", finishDraft);

// ---------- Actions ----------

function undo(): void {
  if (ui.playing || !hist.canUndo) return;
  hist.undo();
  refresh();
}

function redo(): void {
  if (ui.playing || !hist.canRedo) return;
  hist.redo();
  refresh();
}

function clearPaper(): void {
  if (ui.playing || doc.items.length === 0) return;
  doc.items = [];
  refresh();
}

// Shows the items one per second, then the sketch is as before.
function play(): void {
  if (ui.playing) return;
  const total = doc.items.length;
  if (total === 0) return;
  draft = null;
  ui.playing = true;
  ui.shown = 0;
  refresh();

  let shown = 0;
  const id = window.setInterval(() => {
    shown++;
    ui.shown = shown;
    if (shown >= total) {
      window.clearInterval(id);
      ui.playing = false;
    }
    refresh();
  }, 1000);
}

function download(): void {
  if (ui.playing) return;
  const out = document.createElement("canvas");
  out.width = W;
  out.height = H;
  paint(out.getContext("2d")!, doc.items);
  const a = document.createElement("a");
  a.href = out.toDataURL("image/png");
  a.download = "sketch.png";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

undoBtn.addEventListener("click", undo);
redoBtn.addEventListener("click", redo);
clearBtn.addEventListener("click", clearPaper);
playBtn.addEventListener("click", play);
downloadBtn.addEventListener("click", download);

// Ctrl+Z, Ctrl+Y and Escape.
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (draft) {
      draft = null;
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

// ---------- Choices ----------

document.querySelectorAll<HTMLInputElement>('input[name="tool"]').forEach((r) => {
  r.addEventListener("change", () => {
    if (r.checked) ui.tool = r.value as Tool;
  });
});
document.querySelectorAll<HTMLInputElement>('input[name="color"]').forEach((r) => {
  r.addEventListener("change", () => {
    if (r.checked) ui.color = r.value;
  });
});
document.querySelectorAll<HTMLInputElement>('input[name="width"]').forEach((r) => {
  r.addEventListener("change", () => {
    if (r.checked) ui.width = Number(r.value);
  });
});

refresh();
