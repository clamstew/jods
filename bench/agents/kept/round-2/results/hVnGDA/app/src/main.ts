import { store } from "jods";
import { history } from "jods/history";
import { batch } from "jods/batch";

type Tool = "pen" | "line" | "rect";
type Pt = { x: number; y: number };
type Shape = { tool: Tool; color: string; width: number; pts: Pt[] };

const W = 600;
const H = 400;
const PLAY_STEP_MS = 1000;

// The finished shapes. Only this store is in the undo history.
const sketch = store({ shapes: [] as Shape[] });
const sketchHistory = history(sketch, { maxEntries: 1000 });

// Choices and playback state. Not in the history.
const ui = store({
  tool: "pen" as Tool,
  color: "#000000",
  width: 2,
  playing: false,
  shown: 0,
});

// The shape being drawn right now. It is shown on the paper, but it is not
// in the store until the button is released (or the pointer leaves with
// the button still down and is released elsewhere).
let draft: Shape | null = null;
let activeId: number | null = null;

function $<T extends HTMLElement>(selector: string): T {
  const el = document.querySelector<T>(selector);
  if (!el) throw new Error(`Missing element: ${selector}`);
  return el;
}

const canvas = $<HTMLCanvasElement>("#paper");
const ctx = canvas.getContext("2d");
if (!ctx) throw new Error("No 2D canvas context");
const undoBtn = $<HTMLButtonElement>("#undo");
const redoBtn = $<HTMLButtonElement>("#redo");
const clearBtn = $<HTMLButtonElement>("#clear");
const playBtn = $<HTMLButtonElement>("#play");
const downloadBtn = $<HTMLButtonElement>("#download");

function drawShape(s: Shape) {
  const first = s.pts[0];
  ctx!.strokeStyle = s.color;
  ctx!.fillStyle = s.color;
  ctx!.lineWidth = s.width;
  ctx!.lineCap = "round";
  ctx!.lineJoin = "round";

  // A click without movement (or a zero-size line or rectangle) is a dot.
  const allSame = s.pts.every(p => p.x === first.x && p.y === first.y);
  if (allSame) {
    ctx!.beginPath();
    ctx!.arc(first.x, first.y, s.width / 2, 0, Math.PI * 2);
    ctx!.fill();
    return;
  }

  ctx!.beginPath();
  if (s.tool === "rect") {
    const a = s.pts[0];
    const b = s.pts[1];
    ctx!.strokeRect(
      Math.min(a.x, b.x),
      Math.min(a.y, b.y),
      Math.abs(b.x - a.x),
      Math.abs(b.y - a.y),
    );
    return;
  }
  ctx!.moveTo(first.x, first.y);
  for (const p of s.pts.slice(1)) ctx!.lineTo(p.x, p.y);
  ctx!.stroke();
}

function redraw() {
  ctx!.fillStyle = "#ffffff";
  ctx!.fillRect(0, 0, W, H);
  if (ui.playing) {
    for (const s of sketch.shapes.slice(0, ui.shown)) drawShape(s);
    return;
  }
  for (const s of sketch.shapes) drawShape(s);
  if (draft) drawShape(draft);
}

function refresh() {
  redraw();
  undoBtn.disabled = ui.playing || !sketchHistory.canUndo;
  redoBtn.disabled = ui.playing || !sketchHistory.canRedo;
  clearBtn.disabled = ui.playing;
  playBtn.disabled = ui.playing;
  downloadBtn.disabled = ui.playing;
}

sketch.subscribe(refresh);
ui.subscribe(refresh);

// Paper coordinates from the mouse position. Works with any scroll position,
// and points outside the paper are kept, so a line continues when the mouse
// comes back in (the canvas clips what is outside).
function toPaper(e: PointerEvent): Pt {
  const r = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - r.left) * (W / r.width),
    y: (e.clientY - r.top) * (H / r.height),
  };
}

function extendDraft(e: PointerEvent) {
  if (!draft || e.pointerId !== activeId) return;
  if (draft.tool === "pen") {
    const events = e.getCoalescedEvents();
    for (const ev of events.length > 0 ? events : [e]) {
      const p = toPaper(ev);
      const last = draft.pts[draft.pts.length - 1];
      if (p.x !== last.x || p.y !== last.y) draft.pts.push(p);
    }
  } else {
    draft.pts[1] = toPaper(e);
  }
  redraw();
}

function finishDraft() {
  const s = draft;
  draft = null;
  activeId = null;
  if (!s) return;
  batch(sketch, () => {
    sketch.shapes.push(s);
  });
}

function discardDraft() {
  draft = null;
  activeId = null;
  redraw();
}

canvas.addEventListener("pointerdown", (e) => {
  if (e.button !== 0 || ui.playing) return;
  e.preventDefault();
  // Should not happen, but never leave an old stroke stuck.
  if (draft) finishDraft();
  const p = toPaper(e);
  draft = {
    tool: ui.tool,
    color: ui.color,
    width: ui.width,
    pts: ui.tool === "pen" ? [p] : [p, { x: p.x, y: p.y }],
  };
  activeId = e.pointerId;
  redraw();
});

// Window listeners, so a stroke goes on when the mouse leaves the paper and
// ends when the button is released anywhere.
window.addEventListener("pointermove", (e) => extendDraft(e));

window.addEventListener("pointerup", (e) => {
  if (!draft || e.pointerId !== activeId) return;
  extendDraft(e);
  finishDraft();
  redraw();
});

window.addEventListener("pointercancel", (e) => {
  if (!draft || e.pointerId !== activeId) return;
  extendDraft(e);
  finishDraft();
  redraw();
});

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (draft) discardDraft();
    return;
  }
  if (!e.ctrlKey) return;
  const key = e.key.toLowerCase();
  if (key !== "z" && key !== "y") return;
  e.preventDefault();
  if (ui.playing) return;
  if (key === "z") {
    if (sketchHistory.canUndo) sketchHistory.undo();
  } else if (sketchHistory.canRedo) {
    sketchHistory.redo();
  }
});

undoBtn.addEventListener("click", () => {
  if (!ui.playing && sketchHistory.canUndo) sketchHistory.undo();
});

redoBtn.addEventListener("click", () => {
  if (!ui.playing && sketchHistory.canRedo) sketchHistory.redo();
});

clearBtn.addEventListener("click", () => {
  if (ui.playing) return;
  sketch.shapes = [];
});

function play() {
  if (ui.playing) return;
  if (draft) finishDraft();
  const total = sketch.shapes.length;
  if (total === 0) return;

  // Nothing on the paper changes while it plays: drawing, undo, redo, clear
  // and download are all off, so the shapes are the same from start to end.
  ui.shown = 0;
  ui.playing = true;

  const step = () => {
    ui.shown += 1;
    if (ui.shown >= total) {
      ui.playing = false;
      ui.shown = 0;
    } else {
      setTimeout(step, PLAY_STEP_MS);
    }
  };
  setTimeout(step, PLAY_STEP_MS);
}

playBtn.addEventListener("click", play);

downloadBtn.addEventListener("click", () => {
  if (ui.playing) return;
  redraw();
  const link = document.createElement("a");
  link.download = "sketch.png";
  link.href = canvas.toDataURL("image/png");
  link.click();
});

function bindRadios(name: string, apply: (value: string) => void) {
  const inputs = document.querySelectorAll<HTMLInputElement>(`input[name="${name}"]`);
  for (const input of inputs) {
    input.addEventListener("change", () => {
      if (input.checked) apply(input.value);
    });
  }
}

bindRadios("tool", (v) => {
  ui.tool = v as Tool;
});
bindRadios("color", (v) => {
  ui.color = v;
});
bindRadios("width", (v) => {
  ui.width = Number(v);
});

refresh();
