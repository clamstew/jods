import { store } from "jods";

type Tool = "pen" | "line" | "rect";
type Pt = { x: number; y: number };
type Style = { color: string; width: number };
type Shape =
  | (Style & { kind: "pen"; points: Pt[] })
  | (Style & { kind: "line" | "rect"; x1: number; y1: number; x2: number; y2: number });

const W = 600;
const H = 400;

const $ = <T extends HTMLElement>(sel: string): T => document.querySelector<T>(sel)!;
const canvas = $<HTMLCanvasElement>("#paper");
const ctx = canvas.getContext("2d")!;
const undoBtn = $<HTMLButtonElement>("#undo");
const redoBtn = $<HTMLButtonElement>("#redo");
const clearBtn = $<HTMLButtonElement>("#clear");
const playBtn = $<HTMLButtonElement>("#play");
const downloadBtn = $<HTMLButtonElement>("#download");

// Choices and play state. Not part of the sketch, so they make no undo steps.
const ui = store({
  tool: "pen" as Tool,
  color: "#000000",
  width: 2,
  playing: false,
});

// The sketch. Every change makes a new array; old arrays and finished shapes are never edited,
// so an undo stack can just keep references to them.
let shapes: Shape[] = [];
const undoStack: Shape[][] = [];
const redoStack: Shape[][] = [];

// The shape being drawn right now. It is not in `shapes` until the button is released.
let current: Shape | null = null;
let activePointer: number | null = null;
let playCount = 0;

function locked(): boolean {
  return ui.playing || current !== null;
}

function toPaper(e: MouseEvent): Pt {
  const r = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - r.left) * (W / r.width),
    y: (e.clientY - r.top) * (H / r.height),
  };
}

function drawShape(g: CanvasRenderingContext2D, s: Shape) {
  g.strokeStyle = s.color;
  g.fillStyle = s.color;
  g.lineWidth = s.width;
  g.lineCap = "round";
  g.lineJoin = "round";
  g.beginPath();
  if (s.kind === "pen") {
    const [first, ...rest] = s.points;
    if (rest.length === 0) {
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

function render() {
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, W, H);
  const visible = ui.playing ? shapes.slice(0, playCount) : shapes;
  for (const s of visible) drawShape(ctx, s);
  if (current !== null && !ui.playing) drawShape(ctx, current);
}

function update() {
  const playing = ui.playing;
  undoBtn.disabled = playing || undoStack.length === 0;
  redoBtn.disabled = playing || redoStack.length === 0;
  clearBtn.disabled = playing;
  playBtn.disabled = playing;
  downloadBtn.disabled = playing;
  render();
}

function setShapes(next: Shape[]) {
  undoStack.push(shapes);
  redoStack.length = 0;
  shapes = next;
  update();
}

function undo() {
  if (locked()) return;
  const prev = undoStack.pop();
  if (!prev) return;
  redoStack.push(shapes);
  shapes = prev;
  update();
}

function redo() {
  if (locked()) return;
  const next = redoStack.pop();
  if (!next) return;
  undoStack.push(shapes);
  shapes = next;
  update();
}

function clear() {
  if (locked() || shapes.length === 0) return;
  setShapes([]);
}

// The button was released (or the pointer went away): the shape becomes part of the sketch.
function finish() {
  const s = current;
  current = null;
  activePointer = null;
  if (s === null) return;
  // A line or rectangle without any size draws nothing, so it is not kept.
  if (s.kind !== "pen" && s.x1 === s.x2 && s.y1 === s.y2) {
    update();
    return;
  }
  setShapes([...shapes, s]);
}

function play() {
  if (locked() || shapes.length === 0) return;
  const total = shapes.length;
  playCount = 0;
  ui.playing = true;
  const tick = () => {
    playCount += 1;
    if (playCount >= total) {
      ui.playing = false;
    } else {
      window.setTimeout(tick, 1000);
    }
    update();
  };
  window.setTimeout(tick, 1000);
}

function download() {
  if (locked()) return;
  const out = document.createElement("canvas");
  out.width = W;
  out.height = H;
  const g = out.getContext("2d")!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, W, H);
  for (const s of shapes) drawShape(g, s);
  const a = document.createElement("a");
  a.href = out.toDataURL("image/png");
  a.download = "sketch.png";
  a.click();
}

// Pointer handling. Moves and the release are listened to on the window, so drawing goes on
// when the mouse leaves the paper and comes back, and a release outside the paper ends it.
canvas.addEventListener("pointerdown", (e) => {
  if (e.button !== 0 || ui.playing || current !== null) return;
  const p = toPaper(e);
  activePointer = e.pointerId;
  const color = ui.color;
  const width = ui.width;
  const tool = ui.tool;
  if (tool === "pen") {
    current = { kind: "pen", color, width, points: [p] };
  } else {
    current = { kind: tool, color, width, x1: p.x, y1: p.y, x2: p.x, y2: p.y };
  }
  update();
});

window.addEventListener("pointermove", (e) => {
  const cur = current;
  if (cur === null || e.pointerId !== activePointer) return;
  // No button down any more (released where the browser did not tell us): end the drawing.
  if ((e.buttons & 1) === 0) {
    finish();
    return;
  }
  // Coalesced events hold every position the mouse passed, so a fast pen has no gaps.
  const events = e.getCoalescedEvents();
  for (const ev of events.length > 0 ? events : [e]) {
    const p = toPaper(ev);
    if (cur.kind === "pen") {
      const last = cur.points[cur.points.length - 1];
      if (last.x !== p.x || last.y !== p.y) cur.points.push(p);
    } else {
      cur.x2 = p.x;
      cur.y2 = p.y;
    }
  }
  update();
});

const endPointer = (e: PointerEvent) => {
  if (e.pointerId === activePointer) finish();
};
window.addEventListener("pointerup", endPointer);
window.addEventListener("pointercancel", endPointer);

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (current !== null) {
      current = null;
      activePointer = null;
      update();
    }
    return;
  }
  if (!e.ctrlKey || e.altKey || e.shiftKey) return;
  const key = e.key.toLowerCase();
  if (key === "z") {
    e.preventDefault();
    undo();
  } else if (key === "y") {
    e.preventDefault();
    redo();
  }
});

undoBtn.addEventListener("click", () => undo());
redoBtn.addEventListener("click", () => redo());
clearBtn.addEventListener("click", () => clear());
playBtn.addEventListener("click", () => play());
downloadBtn.addEventListener("click", () => download());

for (const r of document.querySelectorAll<HTMLInputElement>('input[name="tool"]')) {
  r.addEventListener("change", () => {
    if (r.checked) ui.tool = r.value as Tool;
  });
}
for (const r of document.querySelectorAll<HTMLInputElement>('input[name="color"]')) {
  r.addEventListener("change", () => {
    if (r.checked) ui.color = r.value;
  });
}
for (const r of document.querySelectorAll<HTMLInputElement>('input[name="width"]')) {
  r.addEventListener("change", () => {
    if (r.checked) ui.width = Number(r.value);
  });
}

ui.subscribe(() => update());
update();
