import { store } from "jods";
import { history } from "jods/history";

const W = 600;
const H = 400;
const STEP_MS = 1000;

type Pt = { x: number; y: number };
type Style = { color: string; width: number };
type Shape =
  | ({ kind: "pen"; points: Pt[] } & Style)
  | ({ kind: "line"; x1: number; y1: number; x2: number; y2: number } & Style)
  | ({ kind: "rect"; x1: number; y1: number; x2: number; y2: number } & Style);

// What is on the paper. Every committed shape is one write, so one undo step.
const sketch = store({ shapes: [] as Shape[] });
const hist = history(sketch, { maxEntries: 10000 });

// Drawing in progress. Not in the store until the button is released.
let draft: Shape | null = null;
let activePointer: number | null = null;

// Playback. While playing, the store is not written to.
let playing = false;
let playList: Shape[] = [];
let shown = 0;

function el<T extends Element>(selector: string): T {
  const found = document.querySelector<T>(selector);
  if (!found) throw new Error(`Missing element ${selector}`);
  return found;
}

const canvas = el<HTMLCanvasElement>("#paper");
canvas.width = W;
canvas.height = H;
const ctx = canvas.getContext("2d")!;
const undoBtn = el<HTMLButtonElement>("#undo");
const redoBtn = el<HTMLButtonElement>("#redo");
const clearBtn = el<HTMLButtonElement>("#clear");
const playBtn = el<HTMLButtonElement>("#play");
const downloadBtn = el<HTMLButtonElement>("#download");

function chosen(name: string): string {
  return el<HTMLInputElement>(`input[name="${name}"]:checked`).value;
}

function toPaper(e: PointerEvent): Pt {
  const r = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - r.left) * (canvas.width / r.width),
    y: (e.clientY - r.top) * (canvas.height / r.height),
  };
}

function drawShape(c: CanvasRenderingContext2D, s: Shape): void {
  c.strokeStyle = s.color;
  c.fillStyle = s.color;
  c.lineWidth = s.width;
  c.beginPath();
  if (s.kind === "pen") {
    if (s.points.length === 1) {
      // A click without moving: a dot
      const p = s.points[0];
      c.arc(p.x, p.y, s.width / 2, 0, Math.PI * 2);
      c.fill();
      return;
    }
    s.points.forEach((p, i) => (i === 0 ? c.moveTo(p.x, p.y) : c.lineTo(p.x, p.y)));
    c.stroke();
  } else if (s.kind === "line") {
    c.moveTo(s.x1, s.y1);
    c.lineTo(s.x2, s.y2);
    c.stroke();
  } else {
    c.rect(s.x1, s.y1, s.x2 - s.x1, s.y2 - s.y1);
    c.stroke();
  }
}

function paint(c: CanvasRenderingContext2D, shapes: readonly Shape[], live: Shape | null): void {
  c.fillStyle = "#ffffff";
  c.fillRect(0, 0, W, H);
  c.lineCap = "round";
  c.lineJoin = "round";
  for (const s of shapes) drawShape(c, s);
  if (live) drawShape(c, live);
}

function draw(): void {
  if (playing) {
    paint(ctx, playList.slice(0, shown), null);
  } else {
    paint(ctx, sketch.shapes, draft);
  }
}

function refresh(): void {
  undoBtn.disabled = playing || !hist.canUndo;
  redoBtn.disabled = playing || !hist.canRedo;
  clearBtn.disabled = playing;
  playBtn.disabled = playing;
  downloadBtn.disabled = playing;
}

function finishDraft(): void {
  const d = draft;
  draft = null;
  activePointer = null;
  if (!d) return;
  // A line or rectangle with no movement is nothing to keep
  if (d.kind !== "pen" && d.x1 === d.x2 && d.y1 === d.y2) {
    draw();
    return;
  }
  sketch.shapes = [...sketch.shapes, d];
  draw();
  refresh();
}

function cancelDraft(): void {
  if (!draft) return;
  draft = null;
  activePointer = null;
  draw();
}

function undo(): void {
  if (playing || !hist.canUndo) return;
  hist.undo();
  draw();
  refresh();
}

function redo(): void {
  if (playing || !hist.canRedo) return;
  hist.redo();
  draw();
  refresh();
}

function clearAll(): void {
  if (playing || sketch.shapes.length === 0) return;
  sketch.shapes = [];
  draw();
  refresh();
}

function play(): void {
  if (playing || draft) return;
  const list = sketch.shapes.slice();
  if (list.length === 0) return;
  playing = true;
  playList = list;
  shown = 0;
  draw();
  refresh();

  const step = (): void => {
    shown += 1;
    draw();
    if (shown >= playList.length) {
      playing = false;
      playList = [];
      shown = 0;
      draw();
      refresh();
    } else {
      setTimeout(step, STEP_MS);
    }
  };
  setTimeout(step, STEP_MS);
}

function download(): void {
  if (playing) return;
  const out = document.createElement("canvas");
  out.width = W;
  out.height = H;
  paint(out.getContext("2d")!, sketch.shapes, null);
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

// Pointer: start on the paper; move and release anywhere, so that leaving the paper
// with the button down does not stop the drawing.
canvas.addEventListener("pointerdown", (e) => {
  if (e.button !== 0 || playing || draft) return;
  e.preventDefault();
  const p = toPaper(e);
  const style: Style = { color: chosen("color"), width: Number(chosen("width")) };
  const tool = chosen("tool");
  if (tool === "pen") {
    draft = { kind: "pen", points: [p], ...style };
  } else if (tool === "line") {
    draft = { kind: "line", x1: p.x, y1: p.y, x2: p.x, y2: p.y, ...style };
  } else {
    draft = { kind: "rect", x1: p.x, y1: p.y, x2: p.x, y2: p.y, ...style };
  }
  activePointer = e.pointerId;
  canvas.setPointerCapture(e.pointerId);
  draw();
});

window.addEventListener("pointermove", (e) => {
  const d = draft;
  if (!d || e.pointerId !== activePointer) return;
  const p = toPaper(e);
  if (d.kind === "pen") {
    d.points.push(p);
  } else {
    d.x2 = p.x;
    d.y2 = p.y;
  }
  draw();
});

window.addEventListener("pointerup", (e) => {
  if (e.pointerId === activePointer) finishDraft();
});

window.addEventListener("pointercancel", (e) => {
  if (e.pointerId === activePointer) finishDraft();
});

canvas.addEventListener("lostpointercapture", (e) => {
  if (e.pointerId === activePointer) finishDraft();
});

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    cancelDraft();
    return;
  }
  if (!(e.ctrlKey || e.metaKey)) return;
  const key = e.key.toLowerCase();
  if (key === "z" && !e.shiftKey) {
    e.preventDefault();
    undo();
  } else if (key === "y") {
    e.preventDefault();
    redo();
  }
});

undoBtn.addEventListener("click", undo);
redoBtn.addEventListener("click", redo);
clearBtn.addEventListener("click", clearAll);
playBtn.addEventListener("click", play);
downloadBtn.addEventListener("click", download);

draw();
refresh();
