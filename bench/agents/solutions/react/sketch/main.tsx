import { StrictMode, useEffect, useReducer, useRef, useState, type PointerEvent } from "react";
import { createRoot } from "react-dom/client";

const WIDTH = 600;
const HEIGHT = 400;
const colors = { Black: "#000000", Red: "#ff0000", Blue: "#0000ff" };
const widths = { Thin: 2, Thick: 12 };
const tools = ["Pen", "Line", "Rectangle"] as const;

type Tool = (typeof tools)[number];
type Point = [number, number];
/** Points of a pen, or the first and the last one of a line or rectangle. */
type Shape = { tool: Tool; color: string; width: number; points: Point[] };

type History = { past: Shape[][]; now: Shape[]; future: Shape[][] };
type Action = { type: "set"; shapes: Shape[] } | { type: "undo" } | { type: "redo" };

function reduce({ past, now, future }: History, action: Action): History {
  if (action.type === "set") return { past: [...past, now], now: action.shapes, future: [] };
  if (action.type === "undo") {
    if (!past.length) return { past, now, future };
    return { past: past.slice(0, -1), now: past.at(-1)!, future: [now, ...future] };
  }
  if (!future.length) return { past, now, future };
  return { past: [...past, now], now: future[0], future: future.slice(1) };
}

function Drawn({ tool, color, width, points }: Shape) {
  const [[x1, y1], [x2, y2]] = [points[0], points.at(-1)!];
  const style = { stroke: color, strokeWidth: width, fill: "none", strokeLinecap: "round" } as const;
  if (tool === "Rectangle") {
    const [x, y] = [Math.min(x1, x2), Math.min(y1, y2)];
    return <rect x={x} y={y} width={Math.abs(x2 - x1)} height={Math.abs(y2 - y1)} {...style} />;
  }
  return <path d={`M ${points.map((point) => point.join(" ")).join(" L ")} l 0 0`} {...style} />;
}

async function download(paper: SVGSVGElement) {
  const copy = paper.cloneNode(true) as Element;
  copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  const image = new Image();
  image.src = `data:image/svg+xml,${encodeURIComponent(copy.outerHTML)}`;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  canvas.getContext("2d")!.drawImage(image, 0, 0);
  Object.assign(document.createElement("a"), { href: canvas.toDataURL(), download: "sketch.png" }).click();
}

function Choice<T extends string>(props: { of: readonly T[]; value: T; onChange: (value: T) => void }) {
  return (
    <p>
      {props.of.map((name) => (
        <label key={name}>
          <input type="radio" checked={props.value === name} onChange={() => props.onChange(name)} /> {name}
        </label>
      ))}
    </p>
  );
}

function App() {
  const [{ past, now, future }, dispatch] = useReducer(reduce, { past: [], now: [], future: [] });
  const [tool, setTool] = useState<Tool>("Pen");
  const [color, setColor] = useState<keyof typeof colors>("Black");
  const [width, setWidth] = useState<keyof typeof widths>("Thin");
  /** What is being drawn. The ref has it too, because events can come before the next render. */
  const [drawing, setDrawing] = useState<Shape | null>(null);
  const current = useRef<Shape | null>(null);
  /** How many shapes "Play" shows now. */
  const [playing, setPlaying] = useState<number | null>(null);
  const paper = useRef<SVGSVGElement>(null);

  const show = (shape: Shape | null) => setDrawing((current.current = shape));

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") show(null);
      if (!event.ctrlKey || current.current || playing !== null) return;
      if (event.key === "z") dispatch({ type: "undo" });
      if (event.key === "y") dispatch({ type: "redo" });
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [playing]);

  useEffect(() => {
    if (playing === null) return;
    const timer = setTimeout(() => setPlaying(playing + 1 < now.length ? playing + 1 : null), 1000);
    return () => clearTimeout(timer);
  }, [playing]);

  const place = (event: PointerEvent): Point => {
    const box = event.currentTarget.getBoundingClientRect();
    return [Math.round(event.clientX - box.x), Math.round(event.clientY - box.y)];
  };
  function down(event: PointerEvent) {
    if (event.button || playing !== null) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    show({ tool, color: colors[color], width: widths[width], points: [place(event)] });
  }
  function move(event: PointerEvent) {
    const shape = current.current;
    if (!shape) return;
    const before = shape.tool === "Pen" ? shape.points : shape.points.slice(0, 1);
    show({ ...shape, points: [...before, place(event)] });
  }
  function up() {
    if (current.current) dispatch({ type: "set", shapes: [...now, current.current] });
    show(null);
  }

  const busy = playing !== null;
  const shapes = busy ? now.slice(0, playing) : drawing ? [...now, drawing] : now;
  return (
    <main>
      <Choice of={tools} value={tool} onChange={setTool} />
      <Choice of={Object.keys(colors) as (keyof typeof colors)[]} value={color} onChange={setColor} />
      <Choice of={Object.keys(widths) as (keyof typeof widths)[]} value={width} onChange={setWidth} />
      <svg
        ref={paper}
        role="img"
        aria-label="Sketch"
        width={WIDTH}
        height={HEIGHT}
        style={{ outline: "1px solid gray", touchAction: "none" }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
      >
        <rect width={WIDTH} height={HEIGHT} fill="white" />
        {shapes.map((shape, i) => (
          <Drawn key={i} {...shape} />
        ))}
      </svg>
      <p>
        <button disabled={busy || !past.length} onClick={() => dispatch({ type: "undo" })}>Undo</button>
        <button disabled={busy || !future.length} onClick={() => dispatch({ type: "redo" })}>Redo</button>
        <button disabled={busy || !now.length} onClick={() => dispatch({ type: "set", shapes: [] })}>Clear</button>
        <button disabled={busy || !now.length} onClick={() => setPlaying(0)}>Play</button>
        <button disabled={busy} onClick={() => download(paper.current!)}>Download</button>
      </p>
    </main>
  );
}

createRoot(document.querySelector("#app")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
