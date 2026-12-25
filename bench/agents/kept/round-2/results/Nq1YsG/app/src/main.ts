import { store } from "jods";
import { history } from "jods/history";
import { batch } from "jods/batch";

type Tool = "pen" | "line" | "rect";
type Pt = { x: number; y: number };
// A pen stroke has many points. A line or rectangle has exactly two: start and current end.
type Item = { tool: Tool; color: string; width: number; points: Pt[] };

const W = 600;
const H = 400;

document.querySelector<HTMLDivElement>("#app")!.innerHTML = `
  <h1>Sketch pad</h1>
  <div class="bar">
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
  <div class="bar">
    <button id="undo">Undo</button>
    <button id="redo">Redo</button>
    <button id="clear">Clear</button>
    <button id="play">Play</button>
    <button id="download">Download</button>
  </div>
  <canvas id="paper" role="img" aria-label="Sketch" width="600" height="400"></canvas>
`;

// What is on the paper. Only finished items are in the store, so each one is one undo step.
const doc = store({ items: [] as Item[] });
const h = history(doc, { maxEntries: 1000 });

const canvas = document.querySelector<HTMLCanvasElement>("#paper")!;
const ctx = canvas.getContext("2d")!;
const undoBtn = document.querySelector<HTMLButtonElement>("#undo")!;
const redoBtn = document.querySelector<HTMLButtonElement>("#redo")!;
const clearBtn = document.querySelector<HTMLButtonElement>("#clear")!;
const playBtn = document.querySelector<HTMLButtonElement>("#play")!;
const downloadBtn = document.querySelector<HTMLButtonElement>("#download")!;

// Choices for what is drawn next.
let tool: Tool = "pen";
let color = "#000000";
let width = 2;

// The item being drawn. It is not in the store until the button is released.
let draft: Item | null = null;
let activeId: number | null = null;

// Playback: shows the first `shown` items, one more each second.
let playing = false;
let shown = 0;

function paint(c: CanvasRenderingContext2D, items: Item[], extra: Item | null): void {
  c.fillStyle = "#ffffff";
  c.fillRect(0, 0, W, H);
  for (const it of extra ? [...items, extra] : items) drawItem(c, it);
}

function drawItem(c: CanvasRenderingContext2D, it: Item): void {
  const first = it.points[0];
  const last = it.points[it.points.length - 1];
  c.strokeStyle = it.color;
  c.fillStyle = it.color;
  c.lineWidth = it.width;
  c.lineCap = "round";
  c.lineJoin = "round";
  if (it.tool === "pen") {
    if (it.points.length === 1) {
      // A click without moving: a dot.
      c.beginPath();
      c.arc(first.x, first.y, it.width / 2, 0, Math.PI * 2);
      c.fill();
      return;
    }
    c.beginPath();
    c.moveTo(first.x, first.y);
    for (const p of it.points.slice(1)) c.lineTo(p.x, p.y);
    c.stroke();
  } else if (it.tool === "line") {
    c.beginPath();
    c.moveTo(first.x, first.y);
    c.lineTo(last.x, last.y);
    c.stroke();
  } else {
    c.strokeRect(
      Math.min(first.x, last.x),
      Math.min(first.y, last.y),
      Math.abs(last.x - first.x),
      Math.abs(last.y - first.y),
    );
  }
}

function redraw(): void {
  if (playing) paint(ctx, doc.items.slice(0, shown), null);
  else paint(ctx, doc.items, draft);
}

function refresh(): void {
  undoBtn.disabled = playing || !h.canUndo;
  redoBtn.disabled = playing || !h.canRedo;
  clearBtn.disabled = playing;
  playBtn.disabled = playing;
  downloadBtn.disabled = playing;
}

function afterChange(): void {
  redraw();
  refresh();
}

// Mouse position in paper pixels (600 x 400), also when the page is scrolled.
function toPaper(e: PointerEvent): Pt {
  const r = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - r.left) * W) / r.width,
    y: ((e.clientY - r.top) * H) / r.height,
  };
}

function addPoint(p: Pt): void {
  if (!draft) return;
  if (draft.tool === "pen") {
    const last = draft.points[draft.points.length - 1];
    if (last.x !== p.x || last.y !== p.y) draft.points.push(p);
  } else {
    draft.points[1] = p;
  }
}

function cancelDraw(): void {
  const id = activeId;
  draft = null;
  activeId = null;
  if (id !== null && canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
  redraw();
}

function finishDraw(p: Pt | null): void {
  const d = draft;
  if (!d) return;
  if (p) addPoint(p);
  const id = activeId;
  draft = null;
  activeId = null;
  if (id !== null && canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);

  const a = d.points[0];
  const b = d.points[d.points.length - 1];
  // A pen stroke is always kept (a click makes a dot). A line or rectangle without size is not.
  const empty = d.tool !== "pen" && a.x === b.x && a.y === b.y;
  if (!empty) {
    batch(doc, () => {
      doc.items.push(d);
    });
  }
  afterChange();
}

canvas.addEventListener("pointerdown", (e) => {
  if (playing || draft || e.button !== 0) return;
  const p = toPaper(e);
  draft = { tool, color, width, points: tool === "pen" ? [p] : [p, { ...p }] };
  activeId = e.pointerId;
  // Keep getting moves and the release, also after the mouse leaves the paper.
  canvas.setPointerCapture(e.pointerId);
  redraw();
});

canvas.addEventListener("pointermove", (e) => {
  if (!draft || e.pointerId !== activeId) return;
  // Use every position the browser saw, so a fast mouse leaves no gaps.
  for (const ev of e.getCoalescedEvents()) addPoint(toPaper(ev));
  redraw();
});

canvas.addEventListener("pointerup", (e) => {
  if (e.pointerId === activeId) finishDraw(toPaper(e));
});

canvas.addEventListener("pointercancel", (e) => {
  if (e.pointerId === activeId) finishDraw(null);
});

canvas.addEventListener("lostpointercapture", (e) => {
  if (e.pointerId === activeId) finishDraw(null);
});

function undo(): void {
  if (playing || draft) return;
  h.undo();
  afterChange();
}

function redo(): void {
  if (playing || draft) return;
  h.redo();
  afterChange();
}

function clearAll(): void {
  if (playing || draft || doc.items.length === 0) return;
  batch(doc, () => {
    doc.items = [];
  });
  afterChange();
}

function play(): void {
  if (playing) return;
  cancelDraw();
  playing = true;
  shown = 0;
  const total = doc.items.length;
  refresh();
  redraw();

  const step = (): void => {
    if (shown < total) shown++;
    redraw();
    if (shown < total) {
      window.setTimeout(step, 1000);
    } else {
      playing = false;
      afterChange();
    }
  };
  window.setTimeout(step, 1000);
}

function download(): void {
  if (playing) return;
  const out = document.createElement("canvas");
  out.width = W;
  out.height = H;
  paint(out.getContext("2d")!, doc.items, draft);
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

for (const r of document.querySelectorAll<HTMLInputElement>('input[name="tool"]')) {
  r.addEventListener("change", () => {
    if (r.checked) tool = r.value as Tool;
  });
}
for (const r of document.querySelectorAll<HTMLInputElement>('input[name="color"]')) {
  r.addEventListener("change", () => {
    if (r.checked) color = r.value;
  });
}
for (const r of document.querySelectorAll<HTMLInputElement>('input[name="width"]')) {
  r.addEventListener("change", () => {
    if (r.checked) width = Number(r.value);
  });
}

undoBtn.addEventListener("click", undo);
redoBtn.addEventListener("click", redo);
clearBtn.addEventListener("click", clearAll);
playBtn.addEventListener("click", play);
downloadBtn.addEventListener("click", download);

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (draft) cancelDraw();
    return;
  }
  if ((e.ctrlKey || e.metaKey) && !e.altKey) {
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

redraw();
refresh();
