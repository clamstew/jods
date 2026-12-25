import { store } from "jods";

type Tool = "pen" | "line" | "rect";
type Pt = { x: number; y: number };
type Item = { tool: Tool; color: string; width: number; pts: Pt[] };

const W = 600;
const H = 400;

// The document and the choices. Every change to `items` is one undo step.
const app = store({
  items: [] as Item[],
  undo: [] as Item[][],
  redo: [] as Item[][],
  tool: "pen" as Tool,
  color: "#000000",
  width: 2,
  playing: false,
  shown: 0,
});

// The shape being drawn right now. It is not in the store, so it is no undo step.
let draft: Item | null = null;
// What Play shows: a copy of the items taken when Play starts.
let playSource: Item[] = [];

function el<T extends HTMLElement>(selector: string): T {
  const found = document.querySelector<T>(selector);
  if (!found) throw new Error(`Missing element: ${selector}`);
  return found;
}

const canvas = el<HTMLCanvasElement>("#paper");
const ctx = canvas.getContext("2d")!;
const undoBtn = el<HTMLButtonElement>("#undo");
const redoBtn = el<HTMLButtonElement>("#redo");
const clearBtn = el<HTMLButtonElement>("#clear");
const playBtn = el<HTMLButtonElement>("#play");
const downloadBtn = el<HTMLButtonElement>("#download");
const toolInputs = document.querySelectorAll<HTMLInputElement>('input[name="tool"]');
const colorInputs = document.querySelectorAll<HTMLInputElement>('input[name="color"]');
const widthInputs = document.querySelectorAll<HTMLInputElement>('input[name="width"]');

function drawItem(it: Item) {
  ctx.strokeStyle = it.color;
  ctx.fillStyle = it.color;
  ctx.lineWidth = it.width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const pts = it.pts;

  if (it.tool === "pen") {
    if (pts.length === 1) {
      // A click without moving: a dot.
      ctx.beginPath();
      ctx.arc(pts[0].x, pts[0].y, it.width / 2, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();
  } else if (it.tool === "line") {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    ctx.lineTo(pts[1].x, pts[1].y);
    ctx.stroke();
  } else {
    const a = pts[0];
    const b = pts[1];
    ctx.strokeRect(
      Math.min(a.x, b.x),
      Math.min(a.y, b.y),
      Math.abs(b.x - a.x),
      Math.abs(b.y - a.y),
    );
  }
}

function render() {
  const list = app.playing ? playSource.slice(0, app.shown) : app.items;

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);
  for (const it of list) drawItem(it);
  if (draft) drawItem(draft);

  undoBtn.disabled = app.playing || app.undo.length === 0;
  redoBtn.disabled = app.playing || app.redo.length === 0;
  clearBtn.disabled = app.playing;
  playBtn.disabled = app.playing;
  downloadBtn.disabled = app.playing;

  for (const r of toolInputs) r.checked = r.value === app.tool;
  for (const r of colorInputs) r.checked = r.value === app.color;
  for (const r of widthInputs) r.checked = Number(r.value) === app.width;
}

function commit(item: Item) {
  app.undo = [...app.undo, app.items];
  app.items = [...app.items, item];
  app.redo = [];
}

function undo() {
  if (app.playing || app.undo.length === 0) return;
  const prev = app.undo[app.undo.length - 1];
  app.undo = app.undo.slice(0, -1);
  app.redo = [...app.redo, app.items];
  app.items = prev;
}

function redo() {
  if (app.playing || app.redo.length === 0) return;
  const next = app.redo[app.redo.length - 1];
  app.redo = app.redo.slice(0, -1);
  app.undo = [...app.undo, app.items];
  app.items = next;
}

function clear() {
  if (app.playing || app.items.length === 0) return;
  app.undo = [...app.undo, app.items];
  app.items = [];
  app.redo = [];
}

function play() {
  if (app.playing || draft || app.items.length === 0) return;
  playSource = app.items.slice();
  const total = playSource.length;
  let n = 0;
  app.shown = 0;
  app.playing = true;
  const id = window.setInterval(() => {
    n++;
    app.shown = n;
    if (n >= total) {
      window.clearInterval(id);
      app.playing = false;
    }
  }, 1000);
}

function download() {
  if (app.playing) return;
  const a = document.createElement("a");
  a.href = canvas.toDataURL("image/png");
  a.download = "sketch.png";
  document.body.append(a);
  a.click();
  a.remove();
}

// Mouse position on the paper, in paper pixels. Can be outside 0..600 / 0..400.
function pos(e: MouseEvent): Pt {
  const r = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - r.left) * W) / r.width,
    y: ((e.clientY - r.top) * H) / r.height,
  };
}

canvas.addEventListener("mousedown", (e) => {
  if (e.button !== 0 || app.playing || draft) return;
  e.preventDefault();
  const p = pos(e);
  const tool = app.tool;
  draft = {
    tool,
    color: app.color,
    width: app.width,
    // Separate objects for each point: one object in two places would get out of step.
    pts: tool === "pen" ? [{ ...p }] : [{ ...p }, { ...p }],
  };
  render();
});

// Listening on the window: the drawing goes on outside the paper, and a release outside ends it.
window.addEventListener("mousemove", (e) => {
  const d = draft;
  if (!d) return;
  const p = pos(e);
  if (d.tool === "pen") {
    const last = d.pts[d.pts.length - 1];
    if (last.x === p.x && last.y === p.y) return;
    d.pts.push(p);
  } else {
    d.pts[1] = p;
  }
  render();
});

window.addEventListener("mouseup", () => {
  const d = draft;
  if (!d) return;
  draft = null;
  const a = d.pts[0];
  const b = d.pts[d.pts.length - 1];
  // A line or rectangle without any movement is nothing to keep.
  if (d.tool !== "pen" && a.x === b.x && a.y === b.y) {
    render();
    return;
  }
  commit({
    tool: d.tool,
    color: d.color,
    width: d.width,
    pts: d.pts.map((p) => ({ x: p.x, y: p.y })),
  });
  render();
});

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (draft) {
      draft = null;
      render();
    }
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
clearBtn.addEventListener("click", clear);
playBtn.addEventListener("click", play);
downloadBtn.addEventListener("click", download);

for (const r of toolInputs) {
  r.addEventListener("change", () => {
    app.tool = r.value as Tool;
  });
}
for (const r of colorInputs) {
  r.addEventListener("change", () => {
    app.color = r.value;
  });
}
for (const r of widthInputs) {
  r.addEventListener("change", () => {
    app.width = Number(r.value);
  });
}

app.subscribe(render);
