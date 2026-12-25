import { store } from "jods";
import { batch } from "jods/batch";
import { history } from "jods/history";

// ---- types -----------------------------------------------------------------

type Tool = "pen" | "line" | "rectangle";
type Pt = { x: number; y: number };

type Shape = { color: string; width: number };
type Pen = Shape & { kind: "pen"; points: Pt[] };
type Segment = Shape & { kind: "line" | "rect"; x1: number; y1: number; x2: number; y2: number };
type Item = Pen | Segment;

// ---- state -----------------------------------------------------------------

const W = 600;
const H = 400;

// What is on the paper. Only this store is in the undo history.
const doc = store({ items: [] as Item[] });
const hist = history(doc, { maxEntries: 1000 });

// Choices and playback. Not in the history.
const ui = store({
  tool: "pen" as Tool,
  color: "#000000",
  width: 2,
  playing: false,
  shown: 0,
});

// The shape being drawn right now. Not in the store, so it is not in the history.
let draft: Item | null = null;

// The snapshot that Play is showing, and its timer.
let playItems: Item[] = [];
let timer: number | undefined;

// ---- elements ---------------------------------------------------------------

function $<T extends Element>(selector: string): T {
  const el = document.querySelector<T>(selector);
  if (!el) throw new Error(`Missing element: ${selector}`);
  return el;
}

const canvas = $<HTMLCanvasElement>("#sketch");
const undoBtn = $<HTMLButtonElement>("#undo");
const redoBtn = $<HTMLButtonElement>("#redo");
const clearBtn = $<HTMLButtonElement>("#clear");
const playBtn = $<HTMLButtonElement>("#play");
const downloadBtn = $<HTMLButtonElement>("#download");

const ctx = canvas.getContext("2d");
if (!ctx) throw new Error("No 2D canvas context");

// ---- drawing ----------------------------------------------------------------

function drawItem(c: CanvasRenderingContext2D, it: Item): void {
  c.strokeStyle = it.color;
  c.fillStyle = it.color;
  c.lineWidth = it.width;
  c.lineCap = "round";
  c.lineJoin = "round";

  if (it.kind === "pen") {
    const pts = it.points;
    if (pts.length === 0) return;
    if (pts.length === 1) {
      // a click without a move leaves a dot
      c.beginPath();
      c.arc(pts[0].x, pts[0].y, it.width / 2, 0, Math.PI * 2);
      c.fill();
      return;
    }
    c.beginPath();
    c.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) c.lineTo(pts[i].x, pts[i].y);
    c.stroke();
    return;
  }

  if (it.kind === "line") {
    c.beginPath();
    c.moveTo(it.x1, it.y1);
    c.lineTo(it.x2, it.y2);
    c.stroke();
    return;
  }

  // rectangle: four sides only, in any direction
  c.strokeRect(
    Math.min(it.x1, it.x2),
    Math.min(it.y1, it.y2),
    Math.abs(it.x2 - it.x1),
    Math.abs(it.y2 - it.y1),
  );
}

function render(): void {
  // While playing, show only the first `shown` items of the snapshot.
  const list = ui.playing ? playItems.slice(0, ui.shown) : doc.items;

  ctx!.fillStyle = "#ffffff";
  ctx!.fillRect(0, 0, W, H);
  for (const it of list) drawItem(ctx!, it);
  if (draft) drawItem(ctx!, draft);

  const busy = ui.playing;
  undoBtn.disabled = busy || !hist.canUndo;
  redoBtn.disabled = busy || !hist.canRedo;
  clearBtn.disabled = busy;
  playBtn.disabled = busy;
  downloadBtn.disabled = busy;
}

// ---- writing to the paper ---------------------------------------------------

function blocked(): boolean {
  return draft !== null || ui.playing;
}

function commit(item: Item): void {
  batch(doc, () => {
    doc.items.push(item);
  });
  hist.flush(); // each stroke, line or rectangle is its own undo step
  render();
}

function toPaper(e: PointerEvent): Pt {
  const r = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - r.left) * (W / r.width),
    y: (e.clientY - r.top) * (H / r.height),
  };
}

canvas.addEventListener("pointerdown", (e) => {
  if (e.button !== 0 || blocked()) return;
  e.preventDefault();
  const p = toPaper(e);
  if (ui.tool === "pen") {
    draft = { kind: "pen", color: ui.color, width: ui.width, points: [p] };
  } else {
    draft = {
      kind: ui.tool === "line" ? "line" : "rect",
      color: ui.color,
      width: ui.width,
      x1: p.x,
      y1: p.y,
      x2: p.x,
      y2: p.y,
    };
  }
  render();
});

// Listen on window, so the drawing goes on when the mouse leaves the paper
// and comes back, and ends when the button is released anywhere.
window.addEventListener("pointermove", (e) => {
  if (!draft) return;
  if (draft.kind === "pen") {
    const coalesced = e.getCoalescedEvents?.() ?? [];
    const events = coalesced.length > 0 ? coalesced : [e];
    for (const ev of events) draft.points.push(toPaper(ev));
  } else {
    const p = toPaper(e);
    draft.x2 = p.x;
    draft.y2 = p.y;
  }
  render();
});

function finishDraft(): void {
  const d = draft;
  if (!d) return;
  draft = null;
  if (d.kind !== "pen" && d.x1 === d.x2 && d.y1 === d.y2) {
    render(); // nothing was dragged, so nothing is drawn
    return;
  }
  commit(d);
}

window.addEventListener("pointerup", finishDraft);
window.addEventListener("pointercancel", finishDraft);

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (draft) {
      draft = null; // given up, and gone
      render();
    }
    return;
  }
  if (e.ctrlKey || e.metaKey) {
    const key = e.key.toLowerCase();
    if (key === "z" && !e.shiftKey) {
      e.preventDefault();
      undo();
    } else if (key === "y") {
      e.preventDefault();
      redo();
    }
  }
});

// ---- undo, redo, clear -------------------------------------------------------

function undo(): void {
  if (blocked()) return;
  hist.undo();
  render();
}

function redo(): void {
  if (blocked()) return;
  hist.redo();
  render();
}

function clearPaper(): void {
  if (blocked() || doc.items.length === 0) return;
  batch(doc, () => {
    doc.items.length = 0;
  });
  hist.flush();
  render();
}

undoBtn.addEventListener("click", undo);
redoBtn.addEventListener("click", redo);
clearBtn.addEventListener("click", clearPaper);

// ---- play --------------------------------------------------------------------

function stopPlay(): void {
  window.clearInterval(timer);
  timer = undefined;
  playItems = [];
  ui.shown = 0;
  ui.playing = false;
  render();
}

function playStep(): void {
  ui.shown += 1;
  if (ui.shown >= playItems.length) stopPlay();
  else render();
}

function play(): void {
  if (blocked() || doc.items.length === 0) return;
  playItems = doc.items.slice();
  ui.shown = 0;
  ui.playing = true;
  timer = window.setInterval(playStep, 1000);
  render();
}

playBtn.addEventListener("click", play);

// ---- download ----------------------------------------------------------------

downloadBtn.addEventListener("click", () => {
  if (blocked()) return;
  canvas.toBlob((blob) => {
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
});

// ---- choices -----------------------------------------------------------------

function bindRadios(name: string, onPick: (value: string) => void): void {
  document
    .querySelectorAll<HTMLInputElement>(`input[name="${name}"]`)
    .forEach((radio) => {
      radio.addEventListener("change", () => {
        if (radio.checked) onPick(radio.value);
      });
    });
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

// ---- start -------------------------------------------------------------------

doc.subscribe(() => render());
ui.subscribe(() => render());
render();
