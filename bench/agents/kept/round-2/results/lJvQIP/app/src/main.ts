import { store } from "jods";
import { history } from "jods/history";

type Tool = "pen" | "line" | "rect";
type Point = { x: number; y: number };
type Style = { color: string; width: number };
type Shape =
  | ({ kind: "pen"; points: Point[] } & Style)
  | ({ kind: "line" | "rect"; x1: number; y1: number; x2: number; y2: number } & Style);

// The drawing itself. Every write here is one undo step.
const paper = store({ shapes: [] as Shape[] });
const sketch = history(paper, { maxEntries: 100000 });

// The carpenter's choices and the play state. Not in the history, so undo never touches them.
const ui = store({
  tool: "pen" as Tool,
  color: "#000000",
  width: 2,
  playing: false,
  shown: null as number | null, // while playing: how many shapes are visible
});

// The stroke or shape being drawn. Kept out of the store until the button is released.
let draft: Shape | null = null;
let drawingId: number | null = null;

const $ = <T extends HTMLElement>(selector: string): T => document.querySelector<T>(selector)!;
const canvas = $<HTMLCanvasElement>("#paper");
const ctx = canvas.getContext("2d")!;
const undoBtn = $<HTMLButtonElement>("#undo");
const redoBtn = $<HTMLButtonElement>("#redo");
const clearBtn = $<HTMLButtonElement>("#clear");
const playBtn = $<HTMLButtonElement>("#play");
const downloadBtn = $<HTMLButtonElement>("#download");

function drawShape(g: CanvasRenderingContext2D, s: Shape): void {
  g.strokeStyle = s.color;
  g.fillStyle = s.color;
  g.lineWidth = s.width;
  g.lineCap = "round";
  g.lineJoin = "round";
  g.beginPath();
  if (s.kind === "pen") {
    const [first, ...rest] = s.points;
    if (!first) return;
    if (rest.length === 0) {
      // A click without moving: a dot.
      g.arc(first.x, first.y, s.width / 2, 0, Math.PI * 2);
      g.fill();
      return;
    }
    g.moveTo(first.x, first.y);
    for (const p of rest) g.lineTo(p.x, p.y);
    g.stroke();
  } else if (s.kind === "line") {
    g.moveTo(s.x1, s.y1);
    g.lineTo(s.x2, s.y2);
    g.stroke();
  } else {
    g.rect(
      Math.min(s.x1, s.x2),
      Math.min(s.y1, s.y2),
      Math.abs(s.x2 - s.x1),
      Math.abs(s.y2 - s.y1),
    );
    g.stroke();
  }
}

function paint(g: CanvasRenderingContext2D, list: readonly Shape[], extra: Shape | null): void {
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, canvas.width, canvas.height);
  for (const s of list) drawShape(g, s);
  if (extra) drawShape(g, extra);
}

function render(): void {
  const playing = ui.playing;
  const all = paper.shapes;
  const visible = playing && ui.shown !== null ? all.slice(0, ui.shown) : all;
  paint(ctx, visible, playing ? null : draft);

  undoBtn.disabled = playing || !sketch.canUndo;
  redoBtn.disabled = playing || !sketch.canRedo;
  clearBtn.disabled = playing;
  playBtn.disabled = playing;
  downloadBtn.disabled = playing;
}

// Mouse position in paper pixels, also when the mouse is outside the paper.
function toPaper(e: PointerEvent): Point {
  const r = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - r.left) * canvas.width) / r.width,
    y: ((e.clientY - r.top) * canvas.height) / r.height,
  };
}

// Ends the drawing and keeps what was drawn. A line or rectangle with no size is not kept.
function finish(): void {
  const s = draft;
  draft = null;
  drawingId = null;
  if (s && (s.kind === "pen" || s.x1 !== s.x2 || s.y1 !== s.y2)) {
    paper.shapes.push(s);
  }
  render();
}

function undo(): void {
  if (ui.playing || draft || !sketch.canUndo) return;
  sketch.undo();
  render();
}

function redo(): void {
  if (ui.playing || draft || !sketch.canRedo) return;
  sketch.redo();
  render();
}

function clear(): void {
  if (ui.playing || draft || paper.shapes.length === 0) return;
  paper.shapes = [];
  render();
}

function play(): void {
  const n = paper.shapes.length;
  if (ui.playing || n === 0) return;
  ui.playing = true;
  ui.shown = 0;
  render();
  for (let i = 1; i <= n; i++) {
    window.setTimeout(() => {
      if (i < n) {
        ui.shown = i;
      } else {
        ui.shown = null;
        ui.playing = false;
      }
      render();
    }, i * 1000);
  }
}

function download(): void {
  if (ui.playing) return;
  const out = document.createElement("canvas");
  out.width = canvas.width;
  out.height = canvas.height;
  const g = out.getContext("2d")!;
  paint(g, paper.shapes, null);
  out.toBlob((blob) => {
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

// Drawing with the mouse. Pointer capture keeps the events coming when the mouse leaves the paper.
canvas.addEventListener("pointerdown", (e) => {
  if (e.button !== 0 || ui.playing) return;
  finish();
  canvas.setPointerCapture(e.pointerId);
  drawingId = e.pointerId;
  const p = toPaper(e);
  const style = { color: ui.color, width: ui.width };
  if (ui.tool === "pen") {
    draft = { kind: "pen", points: [p], ...style };
  } else {
    draft = {
      kind: ui.tool === "line" ? "line" : "rect",
      x1: p.x,
      y1: p.y,
      x2: p.x,
      y2: p.y,
      ...style,
    };
  }
  render();
});

canvas.addEventListener("pointermove", (e) => {
  if (!draft || e.pointerId !== drawingId) return;
  const p = toPaper(e);
  if (draft.kind === "pen") {
    // Each point joins the last one with a line, so fast moves leave no gaps.
    draft.points.push(p);
  } else {
    draft.x2 = p.x;
    draft.y2 = p.y;
  }
  render();
});

canvas.addEventListener("pointerup", (e) => {
  if (e.pointerId === drawingId) finish();
});
canvas.addEventListener("pointercancel", (e) => {
  if (e.pointerId === drawingId) finish();
});
canvas.addEventListener("lostpointercapture", (e) => {
  if (e.pointerId === drawingId) finish();
});

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (draft) {
      if (drawingId !== null && canvas.hasPointerCapture(drawingId)) {
        canvas.releasePointerCapture(drawingId);
      }
      draft = null;
      drawingId = null;
      render();
    }
    return;
  }
  if (!(e.ctrlKey || e.metaKey) || e.shiftKey) return;
  const key = e.key.toLowerCase();
  if (key === "z") {
    e.preventDefault();
    undo();
  } else if (key === "y") {
    e.preventDefault();
    redo();
  }
});

// Tool, color and width: the choice is for what is drawn next.
document.querySelectorAll<HTMLInputElement>('input[name="tool"]').forEach((input) => {
  input.addEventListener("change", () => {
    if (input.checked) ui.tool = input.value as Tool;
  });
});
document.querySelectorAll<HTMLInputElement>('input[name="color"]').forEach((input) => {
  input.addEventListener("change", () => {
    if (input.checked) ui.color = input.value;
  });
});
document.querySelectorAll<HTMLInputElement>('input[name="width"]').forEach((input) => {
  input.addEventListener("change", () => {
    if (input.checked) ui.width = Number(input.value);
  });
});

undoBtn.addEventListener("click", undo);
redoBtn.addEventListener("click", redo);
clearBtn.addEventListener("click", clear);
playBtn.addEventListener("click", play);
downloadBtn.addEventListener("click", download);

paper.subscribe(render);
ui.subscribe(render);
render();
