import { store } from "jods";
import { history } from "jods/history";
import { batch } from "jods/batch";

type Tool = "pen" | "line" | "rect";
type Pt = { x: number; y: number };
type Shape = { tool: Tool; color: string; width: number; points: Pt[] };

const W = 600;
const H = 400;

// Committed shapes. Only these are undoable: the shape being drawn lives outside the store.
const shapes = store({ list: [] as Shape[] });
const hist = history(shapes, { maxEntries: 500 });

function el<T extends Element>(selector: string): T {
  const found = document.querySelector<T>(selector);
  if (!found) throw new Error(`Missing element ${selector}`);
  return found;
}

function checkedValue(name: string): string {
  const input = document.querySelector<HTMLInputElement>(`input[name="${name}"]:checked`);
  if (!input) throw new Error(`No choice for ${name}`);
  return input.value;
}

const paper = el<HTMLCanvasElement>("#paper");
const ctx = paper.getContext("2d")!;
const undoBtn = el<HTMLButtonElement>("#undo");
const redoBtn = el<HTMLButtonElement>("#redo");
const clearBtn = el<HTMLButtonElement>("#clear");
const playBtn = el<HTMLButtonElement>("#play");
const downloadBtn = el<HTMLButtonElement>("#download");

let current: Shape | null = null; // shape being drawn, not yet in the store
let activePointer: number | null = null;
let playing = false;
let playCount: number | null = null; // null: show the whole sketch

function strokeShape(c: CanvasRenderingContext2D, s: Shape): void {
  c.strokeStyle = s.color;
  c.fillStyle = s.color;
  c.lineWidth = s.width;
  c.lineCap = "round";
  c.lineJoin = "round";
  const p = s.points;
  if (s.tool === "pen") {
    const isDot = p.every((q) => q.x === p[0].x && q.y === p[0].y);
    if (isDot) {
      c.beginPath();
      c.arc(p[0].x, p[0].y, s.width / 2, 0, Math.PI * 2);
      c.fill();
      return;
    }
    c.beginPath();
    c.moveTo(p[0].x, p[0].y);
    for (const q of p.slice(1)) c.lineTo(q.x, q.y);
    c.stroke();
    return;
  }
  const [a, b] = p;
  c.beginPath();
  if (s.tool === "line") {
    c.moveTo(a.x, a.y);
    c.lineTo(b.x, b.y);
  } else {
    c.rect(a.x, a.y, b.x - a.x, b.y - a.y);
  }
  c.stroke();
}

function paint(c: CanvasRenderingContext2D, list: readonly Shape[]): void {
  c.fillStyle = "#ffffff";
  c.fillRect(0, 0, W, H);
  for (const s of list) strokeShape(c, s);
}

function render(): void {
  const all = shapes.list;
  const shown = playCount ?? all.length;
  paint(ctx, all.slice(0, shown));
  if (current) strokeShape(ctx, current);

  undoBtn.disabled = playing || !hist.canUndo;
  redoBtn.disabled = playing || !hist.canRedo;
  clearBtn.disabled = playing;
  playBtn.disabled = playing;
  downloadBtn.disabled = playing;
}

// Position on the paper in paper pixels, for any scroll position and any CSS scaling.
function pos(e: PointerEvent): Pt {
  const r = paper.getBoundingClientRect();
  return {
    x: ((e.clientX - r.left) * W) / r.width,
    y: ((e.clientY - r.top) * H) / r.height,
  };
}

// Ends the shape being drawn. commit=false (Escape) throws it away.
function finish(commit: boolean): void {
  const s = current;
  const pid = activePointer;
  current = null;
  activePointer = null;
  if (pid !== null && paper.hasPointerCapture(pid)) paper.releasePointerCapture(pid);

  if (s && commit) {
    const isDegenerate =
      s.tool !== "pen" && s.points[0].x === s.points[1].x && s.points[0].y === s.points[1].y;
    // A pen click always leaves a dot; a line or rectangle with no size leaves nothing.
    if (!isDegenerate) shapes.list.push(s);
  }
  render();
}

paper.addEventListener("pointerdown", (e) => {
  if (playing || current || e.button !== 0) return;
  e.preventDefault();
  const p = pos(e);
  const tool = checkedValue("tool") as Tool;
  current = {
    tool,
    color: checkedValue("color"),
    width: Number(checkedValue("width")),
    points: tool === "pen" ? [p] : [p, { ...p }],
  };
  activePointer = e.pointerId;
  paper.setPointerCapture(e.pointerId);
  render();
});

// Pointer capture keeps these events coming while the mouse is outside the paper.
paper.addEventListener("pointermove", (e) => {
  if (!current || e.pointerId !== activePointer) return;
  if (e.buttons === 0) {
    // The button was released where we did not see it.
    finish(true);
    return;
  }
  const p = pos(e);
  if (current.tool === "pen") {
    const last = current.points[current.points.length - 1];
    if (last.x !== p.x || last.y !== p.y) current.points.push(p);
  } else {
    current.points[1] = p;
  }
  render();
});

function onRelease(e: PointerEvent): void {
  if (current && e.pointerId === activePointer) finish(true);
}
window.addEventListener("pointerup", onRelease);
window.addEventListener("pointercancel", onRelease);
paper.addEventListener("lostpointercapture", onRelease);

function undo(): void {
  if (playing || !hist.canUndo) return;
  hist.undo();
  render();
}

function redo(): void {
  if (playing || !hist.canRedo) return;
  hist.redo();
  render();
}

function clearPaper(): void {
  if (playing || shapes.list.length === 0) return;
  batch(shapes, () => {
    shapes.list.length = 0;
  });
  render();
}

function play(): void {
  const n = shapes.list.length;
  if (playing || n === 0) return;
  playing = true;
  playCount = 0;
  render();
  for (let i = 1; i <= n; i++) {
    window.setTimeout(() => {
      playCount = i;
      render();
    }, i * 1000);
  }
  window.setTimeout(() => {
    playing = false;
    playCount = null;
    render();
  }, n * 1000);
}

function download(): void {
  if (playing) return;
  const off = document.createElement("canvas");
  off.width = W;
  off.height = H;
  const c = off.getContext("2d")!;
  paint(c, shapes.list);
  if (current) strokeShape(c, current);
  const a = document.createElement("a");
  a.href = off.toDataURL("image/png");
  a.download = "sketch.png";
  document.body.append(a);
  a.click();
  a.remove();
}

undoBtn.addEventListener("click", undo);
redoBtn.addEventListener("click", redo);
clearBtn.addEventListener("click", clearPaper);
playBtn.addEventListener("click", play);
downloadBtn.addEventListener("click", download);

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (current) finish(false);
    return;
  }
  if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
  const key = e.key.toLowerCase();
  if (key === "z") {
    e.preventDefault();
    undo();
  } else if (key === "y") {
    e.preventDefault();
    redo();
  }
});

render();
