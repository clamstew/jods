import { store } from "jods";
import { JodsElement } from "jods/element";
import { history } from "jods/history";
import { html } from "jods/html";

type Point = { x: number; y: number };
type Tool = "Pen" | "Line" | "Rectangle";
/** All points of a pen, but only the first and the last one of the others. */
type Shape = { tool: Tool; color: string; width: number; points: Point[] };

const colors: Record<string, string> = { Black: "black", Red: "red", Blue: "blue" };
const widths: Record<string, number> = { Thin: 2, Thick: 12 };

const paper = store({ shapes: [] as Shape[] });
const steps = history(paper);
const choice = store({ tool: "Pen", color: "Black", width: "Thin" });
/** How many shapes are shown while the sketch is played, or -1. */
const player = store({ shown: -1 });

function drawShape(context: CanvasRenderingContext2D, { tool, color, width, points }: Shape) {
  const [first, last] = [points[0], points[points.length - 1]];
  context.strokeStyle = color;
  context.lineWidth = width;
  context.lineCap = context.lineJoin = "round";
  context.beginPath();
  if (tool === "Rectangle") context.rect(first.x, first.y, last.x - first.x, last.y - first.y);
  else {
    context.moveTo(first.x, first.y);
    // A bit to the right: a line without any length would not even leave a dot.
    for (const { x, y } of points) context.lineTo(x + 0.01, y);
  }
  context.stroke();
}

class SketchPad extends JodsElement {
  /** What is being drawn now. It is not in a store: only the canvas shows it. */
  drawing: Shape | null = null;
  shapes: readonly Shape[] = [];

  get canvas() {
    return this.querySelector("canvas")!;
  }

  paint() {
    const context = this.canvas.getContext("2d")!;
    context.fillStyle = "white";
    context.fillRect(0, 0, 600, 400);
    for (const shape of this.shapes) drawShape(context, shape);
    if (this.drawing) drawShape(context, this.drawing);
  }
  onrender() {
    this.paint();
  }

  onconnect() {
    const { signal } = this;
    window.addEventListener("pointermove", (event) => this.move(event), { signal });
    window.addEventListener("pointerup", () => this.finish(true), { signal });
    window.addEventListener("keydown", (event) => this.key(event), { signal });
  }

  point(event: PointerEvent): Point {
    const { left, top } = this.canvas.getBoundingClientRect();
    return { x: event.clientX - left, y: event.clientY - top };
  }
  start(event: PointerEvent) {
    if (event.button !== 0 || player.shown >= 0) return;
    event.preventDefault();
    this.drawing = {
      tool: choice.tool as Tool,
      color: colors[choice.color],
      width: widths[choice.width],
      points: [this.point(event)],
    };
    this.paint();
  }
  move(event: PointerEvent) {
    if (!this.drawing) return;
    const { tool, points } = this.drawing;
    if (tool !== "Pen") points.length = 1;
    points.push(this.point(event));
    this.paint();
  }
  finish(keep: boolean) {
    const { drawing } = this;
    if (!drawing) return;
    this.drawing = null;
    if (keep) paper.shapes.push(drawing);
    else this.paint();
  }
  key(event: KeyboardEvent) {
    if (event.key === "Escape") this.finish(false);
    if (!event.ctrlKey || this.drawing || player.shown >= 0) return;
    if (event.key === "z") steps.undo();
    if (event.key === "y") steps.redo();
  }

  play() {
    player.shown = 0;
    const timer = setInterval(() => {
      if (++player.shown < paper.shapes.length) return;
      player.shown = -1;
      clearInterval(timer);
    }, 1000);
  }

  download() {
    const link = document.createElement("a");
    link.href = this.canvas.toDataURL("image/png");
    link.download = "sketch.png";
    link.click();
  }

  choices(of: "tool" | "color" | "width", names: string[]) {
    return html`<p>
      ${names.map(
        (name) => html`<label>
          <input type="radio" name=${of} .checked=${choice[of] === name} @change=${() => (choice[of] = name)} />
          ${name}
        </label>`
      )}
    </p>`;
  }

  render() {
    const plays = player.shown >= 0;
    this.shapes = plays ? paper.shapes.slice(0, player.shown) : [...paper.shapes];
    return html`
      ${this.choices("tool", ["Pen", "Line", "Rectangle"])}
      ${this.choices("color", Object.keys(colors))}
      ${this.choices("width", Object.keys(widths))}
      <canvas
        width="600"
        height="400"
        role="img"
        aria-label="Sketch"
        style="outline: 1px solid silver; touch-action: none"
        @pointerdown=${(event: PointerEvent) => this.start(event)}
      ></canvas>
      <p>
        <button ?disabled=${plays || !steps.canUndo} @click=${() => steps.undo()}>Undo</button>
        <button ?disabled=${plays || !steps.canRedo} @click=${() => steps.redo()}>Redo</button>
        <button ?disabled=${plays || !this.shapes.length} @click=${() => (paper.shapes = [])}>Clear</button>
        <button ?disabled=${plays || !this.shapes.length} @click=${() => this.play()}>Play</button>
        <button ?disabled=${plays} @click=${() => this.download()}>Download</button>
      </p>
    `;
  }
}
SketchPad.define("sketch-pad");

document.querySelector("#app")!.append(document.createElement("sketch-pad"));
