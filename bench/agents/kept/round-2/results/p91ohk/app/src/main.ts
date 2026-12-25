import { store } from "jods";
import { history } from "jods/history";

type Pt = { x: number; y: number };
type Tool = "pen" | "line" | "rect";
type Shape =
  | { kind: "pen"; color: string; width: number; points: Pt[] }
  | { kind: "line"; color: string; width: number; from: Pt; to: Pt }
  | { kind: "rect"; color: string; width: number; from: Pt; to: Pt };

const PAPER_W = 600;
const PAPER_H = 400;

// What is on the paper. Every write here is one undo step.
const sketch = store({ shapes: [] as Shape[] });
const hist = history(sketch, { maxEntries: 1000 });

// Choices for what is drawn next. Not in the history, so undo leaves them alone.
const ui = store({ tool: "pen" as Tool, color: "#000000", width: 2 });

// Playback state. Not in the history either.
const view = store({ playing: false, shown: 0 });

// The shape being drawn right now. Kept out of the store until the button is released.
let draft: Shape | null = null;
let draftId: number | null = null;
let timer: number | undefined;

document.querySelector<HTMLDivElement>("#app")!.innerHTML = `
  <h1>Sketch pad</h1>
  <div class="row">
    <fieldset>
      <legend>Tool</legend>
      <label><input type="radio" name="tool" value="pen" /> Pen</label>
      <label><input type="radio" name="tool" value="line" /> Line</label>
      <label><input type="radio" name="tool" value="rect" /> Rectangle</label>
    </fieldset>
    <fieldset>
      <legend>Color</legend>
      <label><input type="radio" name="color" value="#000000" /> Black</label>
      <label><input type="radio" name="color" value="#ff0000" /> Red</label>
      <label><input type="radio" name="color" value="#0000ff" /> Blue</label>
    </fieldset>
    <fieldset>
      <legend>Width</legend>
      <label><input type="radio" name="width" value="2" /> Thin</label>
      <label><input type="radio" name="width" value="12" /> Thick</label>
    </fieldset>
  </div>
  <div class="row">
    <button type="button" id="undo">Undo</button>
    <button type="button" id="redo">Redo</button>
    <button type="button" id="clear">Clear</button>
    <button type="button" id="play">Play</button>
    <button type="button" id="download">Download</button>
  </div>
  <canvas id="paper" role="img" aria-label="Sketch" width="600" height="400"></canvas>
`;

const $ = <T extends Element>(sel: string) => document.querySelector<T>(sel)!;
const canvas = $<HTMLCanvasElement>("#paper");
const ctx = canvas.getContext("2d")!;
const undoBtn = $<HTMLButtonElement>("#undo");
const redoBtn = $<HTMLButtonElement>("#redo");
const clearBtn = $<HTMLButtonElement>("#clear");
const playBtn = $<HTMLButtonElement>("#play");
const downloadBtn = $<HTMLButtonElement>("#download");

function drawShape(c: CanvasRenderingContext2D, s: Shape): void {
  c.strokeStyle = s.color;
  c.fillStyle = s.color;
  c.lineWidth = s.width;
  c.beginPath();
  if (s.kind === "pen") {
    const first = s.points[0];
    if (s.points.length === 1) {
      // A click without moving: a dot.
      c.arc(first.x, first.y, s.width / 2, 0, Math.PI * 2);
      c.fill();
      return;
    }
    c.moveTo(first.x, first.y);
    for (const p of s.points.slice(1)) c.lineTo(p.x, p.y);
    c.stroke();
  } else if (s.kind === "line") {
    c.moveTo(s.from.x, s.from.y);
    c.lineTo(s.to.x, s.to.y);
    c.stroke();
  } else {
    const x = Math.min(s.from.x, s.to.x);
    const y = Math.min(s.from.y, s.to.y);
    c.strokeRect(x, y, Math.abs(s.to.x - s.from.x), Math.abs(s.to.y - s.from.y));
  }
}

// Paints a white paper with the shapes, and the extra shape on top if there is one.
function paintOn(c: CanvasRenderingContext2D, shapes: readonly Shape[], extra: Shape | null): void {
  c.save();
  c.fillStyle = "#ffffff";
  c.fillRect(0, 0, PAPER_W, PAPER_H);
  c.lineCap = "round";
  c.lineJoin = "round";
  for (const s of shapes) drawShape(c, s);
  if (extra) drawShape(c, extra);
  c.restore();
}

function paint(): void {
  if (view.playing) {
    paintOn(ctx, sketch.shapes.slice(0, view.shown), null);
  } else {
    paintOn(ctx, sketch.shapes, draft);
  }
}

function syncRadios(): void {
  document.querySelectorAll<HTMLInputElement>("input[type=radio]").forEach((r) => {
    if (r.name === "tool") r.checked = r.value === ui.tool;
    else if (r.name === "color") r.checked = r.value === ui.color;
    else r.checked = Number(r.value) === ui.width;
  });
}

function render(): void {
  paint();
  syncRadios();
  const busy = view.playing;
  undoBtn.disabled = busy || !hist.canUndo;
  redoBtn.disabled = busy || !hist.canRedo;
  clearBtn.disabled = busy;
  playBtn.disabled = busy;
  downloadBtn.disabled = busy;
}

// Position on the paper, in paper pixels. Points outside the paper are kept; the canvas clips them.
function pointAt(e: PointerEvent): Pt {
  const r = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - r.left) * (PAPER_W / r.width),
    y: (e.clientY - r.top) * (PAPER_H / r.height),
  };
}

function extend(d: Shape, p: Pt): void {
  if (d.kind === "pen") {
    const last = d.points[d.points.length - 1];
    if (last.x !== p.x || last.y !== p.y) d.points.push(p);
  } else {
    d.to = p;
  }
}

function releaseCapture(): void {
  if (draftId !== null && canvas.hasPointerCapture(draftId)) {
    canvas.releasePointerCapture(draftId);
  }
}

// Gives up what is being drawn. It is not kept.
function cancelDraft(): void {
  if (!draft) return;
  releaseCapture();
  draft = null;
  draftId = null;
  render();
}

// Ends the drawing and puts it on the paper as one step.
function endDraft(e: PointerEvent | null): void {
  const d = draft;
  if (!d) return;
  if (e) extend(d, pointAt(e));
  releaseCapture();
  draft = null;
  draftId = null;
  sketch.shapes.push(d);
  render();
}

canvas.addEventListener("pointerdown", (e) => {
  if (e.button !== 0 || view.playing) return;
  e.preventDefault();
  // A stroke that was never ended: keep it, so it does not block the new one.
  endDraft(null);
  const p = pointAt(e);
  const base = { color: ui.color, width: ui.width };
  const tool = ui.tool;
  if (tool === "pen") draft = { kind: "pen", ...base, points: [p] };
  else draft = { kind: tool, ...base, from: p, to: p };
  draftId = e.pointerId;
  canvas.setPointerCapture(e.pointerId);
  render();
});

canvas.addEventListener("pointermove", (e) => {
  const d = draft;
  if (!d || e.pointerId !== draftId) return;
  if (e.buttons === 0) {
    // The button was released where we could not see it.
    endDraft(e);
    return;
  }
  extend(d, pointAt(e));
  render();
});

canvas.addEventListener("pointerup", (e) => {
  if (e.pointerId === draftId) endDraft(e);
});

canvas.addEventListener("pointercancel", (e) => {
  if (e.pointerId === draftId) endDraft(null);
});

function undo(): void {
  if (view.playing) return;
  hist.undo();
  render();
}

function redo(): void {
  if (view.playing) return;
  hist.redo();
  render();
}

undoBtn.addEventListener("click", undo);
redoBtn.addEventListener("click", redo);

clearBtn.addEventListener("click", () => {
  if (view.playing) return;
  cancelDraft();
  if (sketch.shapes.length === 0) return;
  sketch.shapes = [];
  render();
});

function stopPlay(): void {
  window.clearInterval(timer);
  timer = undefined;
  view.playing = false;
  view.shown = 0;
  render();
}

function play(): void {
  if (view.playing || sketch.shapes.length === 0) return;
  cancelDraft();
  const total = sketch.shapes.length;
  view.playing = true;
  view.shown = 0;
  render();
  timer = window.setInterval(() => {
    view.shown += 1;
    if (view.shown >= total) {
      stopPlay();
    } else {
      render();
    }
  }, 1000);
}

playBtn.addEventListener("click", play);

function download(): void {
  if (view.playing) return;
  const out = document.createElement("canvas");
  out.width = PAPER_W;
  out.height = PAPER_H;
  paintOn(out.getContext("2d")!, sketch.shapes, draft);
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

downloadBtn.addEventListener("click", download);

document.querySelectorAll<HTMLInputElement>("input[type=radio]").forEach((r) => {
  r.addEventListener("change", () => {
    if (r.name === "tool") ui.tool = r.value as Tool;
    else if (r.name === "color") ui.color = r.value;
    else ui.width = Number(r.value);
    render();
  });
});

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    cancelDraft();
    return;
  }
  if (!(e.ctrlKey || e.metaKey) || view.playing) return;
  const key = e.key.toLowerCase();
  if (key === "z" && !e.shiftKey) {
    e.preventDefault();
    undo();
  } else if (key === "y") {
    e.preventDefault();
    redo();
  }
});

render();
