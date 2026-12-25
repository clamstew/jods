import { store } from "jods";
import { html, render } from "jods/html";

type Tool = "pen" | "line" | "rect";
type Pt = { x: number; y: number };
type Shape = { tool: Tool; color: string; width: number; points: Pt[] };

const W = 600;
const H = 400;

// All state lives in one store. Undo and redo keep JSON snapshots of the shapes,
// so they hold plain strings and no store proxies.
const app = store({
  tool: "pen" as Tool,
  color: "#000000",
  width: 2,
  shapes: [] as Shape[], // what is on the paper, in drawing order
  draft: null as Shape | null, // the line or rectangle being drawn, or the pen stroke
  past: [] as string[],
  future: [] as string[],
  playing: false,
  playCount: 0, // how many shapes Play has shown so far
});

const canvas = document.querySelector<HTMLCanvasElement>("#paper")!;
const ctx = canvas.getContext("2d")!;
const controls = document.querySelector<HTMLDivElement>("#controls")!;

// ---------- drawing ----------

function paint(c: CanvasRenderingContext2D, list: Shape[]) {
  c.fillStyle = "#ffffff";
  c.fillRect(0, 0, W, H);
  c.lineCap = "round";
  c.lineJoin = "round";
  for (const s of list) {
    const p = s.points;
    c.strokeStyle = s.color;
    c.fillStyle = s.color;
    c.lineWidth = s.width;
    if (s.tool === "pen") {
      if (p.length === 1) {
        c.beginPath();
        c.arc(p[0].x, p[0].y, s.width / 2, 0, Math.PI * 2);
        c.fill();
      } else if (p.length > 1) {
        c.beginPath();
        c.moveTo(p[0].x, p[0].y);
        for (let i = 1; i < p.length; i++) c.lineTo(p[i].x, p[i].y);
        c.stroke();
      }
    } else if (p.length >= 2) {
      if (s.tool === "line") {
        c.beginPath();
        c.moveTo(p[0].x, p[0].y);
        c.lineTo(p[1].x, p[1].y);
        c.stroke();
      } else {
        c.strokeRect(
          Math.min(p[0].x, p[1].x),
          Math.min(p[0].y, p[1].y),
          Math.abs(p[1].x - p[0].x),
          Math.abs(p[1].y - p[0].y),
        );
      }
    }
  }
}

// What the paper shows now: during Play, only the first playCount shapes; otherwise all, plus the draft.
function visibleShapes(): Shape[] {
  if (app.playing) return app.shapes.slice(0, app.playCount);
  const list: Shape[] = [...app.shapes];
  const d = app.draft;
  if (d) list.push(d);
  return list;
}

// Convert a mouse position to paper pixels. Works after scrolling and if the canvas is scaled by CSS.
function toPaper(e: MouseEvent): Pt {
  const r = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - r.left) * W) / r.width,
    y: ((e.clientY - r.top) * H) / r.height,
  };
}

// ---------- history ----------

function remember() {
  app.past.push(JSON.stringify(app.shapes));
  app.future = [];
}

function undo() {
  if (app.playing || app.past.length === 0) return;
  const prev = app.past.pop()!;
  app.future.push(JSON.stringify(app.shapes));
  app.shapes = JSON.parse(prev) as Shape[];
}

function redo() {
  if (app.playing || app.future.length === 0) return;
  const next = app.future.pop()!;
  app.past.push(JSON.stringify(app.shapes));
  app.shapes = JSON.parse(next) as Shape[];
}

function clear() {
  if (app.playing || app.shapes.length === 0) return;
  remember();
  app.shapes = [];
}

// ---------- drawing with the mouse ----------

let strokeId: number | null = null; // pointer id of the mouse button that is drawing

function cancelStroke() {
  const id = strokeId;
  strokeId = null;
  app.draft = null;
  if (id !== null && canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
}

function endStroke(e: PointerEvent) {
  if (e.pointerId !== strokeId) return;
  strokeId = null;
  const d = app.draft;
  app.draft = null;
  if (!d) return;
  const shape: Shape = JSON.parse(JSON.stringify(d));
  const [a, b] = shape.points;
  // A line or rectangle with no movement would be an invisible undo step: drop it.
  if (shape.tool !== "pen" && a.x === b.x && a.y === b.y) return;
  remember();
  app.shapes.push(shape);
}

canvas.addEventListener("pointerdown", (e) => {
  if (app.playing || strokeId !== null || e.button !== 0) return;
  e.preventDefault();
  strokeId = e.pointerId;
  canvas.setPointerCapture(e.pointerId); // keeps moves and the release even outside the paper
  const p = toPaper(e);
  app.draft = {
    tool: app.tool,
    color: app.color,
    width: app.width,
    points: app.tool === "pen" ? [p] : [p, p],
  };
});

canvas.addEventListener("pointermove", (e) => {
  const d = app.draft;
  if (e.pointerId !== strokeId || !d) return;
  // Coalesced events hold every position the browser saw, so a fast pen has no gaps.
  const events = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
  for (const ev of events) {
    const p = toPaper(ev);
    if (d.tool === "pen") {
      const last = d.points[d.points.length - 1];
      if (last.x !== p.x || last.y !== p.y) d.points.push(p);
    } else {
      d.points[1] = p;
    }
  }
});

canvas.addEventListener("pointerup", endStroke);
canvas.addEventListener("pointercancel", endStroke);
canvas.addEventListener("lostpointercapture", endStroke);

// ---------- keyboard ----------

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    cancelStroke();
    return;
  }
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
  const key = e.key.toLowerCase();
  if (key === "z" && !e.shiftKey) {
    e.preventDefault();
    undo();
  } else if (key === "y" && !e.shiftKey) {
    e.preventDefault();
    redo();
  }
});

// ---------- play ----------

let timer: number | undefined;

function stopPlay() {
  if (timer !== undefined) clearInterval(timer);
  timer = undefined;
  app.playCount = 0;
  app.playing = false;
}

function play() {
  if (app.playing || app.shapes.length === 0) return;
  cancelStroke();
  const total = app.shapes.length;
  app.playCount = 0;
  app.playing = true;
  timer = window.setInterval(() => {
    app.playCount++;
    if (app.playCount >= total) stopPlay();
  }, 1000);
}

// ---------- download ----------

function download() {
  if (app.playing) return;
  const off = document.createElement("canvas");
  off.width = W;
  off.height = H;
  paint(off.getContext("2d")!, visibleShapes());
  off.toBlob((blob) => {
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

// ---------- controls ----------

const tools: [Tool, string][] = [
  ["pen", "Pen"],
  ["line", "Line"],
  ["rect", "Rectangle"],
];
const colors: [string, string][] = [
  ["#000000", "Black"],
  ["#ff0000", "Red"],
  ["#0000ff", "Blue"],
];
const widths: [number, string][] = [
  [2, "Thin"],
  [12, "Thick"],
];

function panel() {
  return html`
    <fieldset>
      <legend>Tool</legend>
      ${tools.map(
        ([v, label]) => html`<label><input type="radio" name="tool" .checked=${app.tool === v} @change=${() => { app.tool = v; }} /> ${label}</label>`,
      )}
    </fieldset>
    <fieldset>
      <legend>Color</legend>
      ${colors.map(
        ([v, label]) => html`<label><input type="radio" name="color" .checked=${app.color === v} @change=${() => { app.color = v; }} /> ${label}</label>`,
      )}
    </fieldset>
    <fieldset>
      <legend>Width</legend>
      ${widths.map(
        ([v, label]) => html`<label><input type="radio" name="width" .checked=${app.width === v} @change=${() => { app.width = v; }} /> ${label}</label>`,
      )}
    </fieldset>
    <div class="buttons">
      <button type="button" ?disabled=${app.playing || app.past.length === 0} @click=${() => undo()}>Undo</button>
      <button type="button" ?disabled=${app.playing || app.future.length === 0} @click=${() => redo()}>Redo</button>
      <button type="button" ?disabled=${app.playing} @click=${() => clear()}>Clear</button>
      <button type="button" ?disabled=${app.playing} @click=${() => play()}>Play</button>
      <button type="button" ?disabled=${app.playing} @click=${() => download()}>Download</button>
    </div>
  `;
}

// One subscription redraws the paper and the controls after every change.
app.subscribe(() => {
  paint(ctx, visibleShapes());
  render(controls, panel());
});
