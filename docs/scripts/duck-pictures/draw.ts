// Runs in the browser that make.mjs opens. Draws one layer of the 3D scene in its first pose.
import { Mesh, type Material, type Object3D } from "three";
import { createRenderer, createStage, dressDuck, dressPip, VIEW } from "../../src/components/HomepageHero/scene/stage";

type Layer = "stump" | "pip" | "duck";
interface State {
  mood: string;
  acorns: number;
  hood: boolean;
  hoodie: string;
}

/** The pictures go past the view on every side, for boxes with another shape. */
const MORE = 1.5;
const WIDTH = Math.round(VIEW.width * MORE);
const HEIGHT = Math.round(VIEW.height * MORE);
/** Lower than this, the stump is always behind the desk. */
const DESK = 900 + (HEIGHT - VIEW.height) / 2;
/** Drawn larger and made smaller, for smooth edges. */
const SHARP = 2;

export function draw(layer: Layer, state: State): HTMLCanvasElement {
  const { scene, camera, table, pip, duck, fit } = createStage();
  const renderer = createRenderer();
  renderer.setSize(WIDTH * SHARP, HEIGHT * SHARP, false);
  fit(WIDTH, HEIGHT);
  camera.zoom /= MORE;
  camera.updateProjectionMatrix();
  dressPip(pip, state);
  dressDuck(duck, state);
  for (const mascot of [pip, duck]) {
    mascot.settle();
    mascot.step(0);
  }
  const parts: Record<Layer, Object3D[]> = {
    stump: table.children.filter((child) => child !== pip.root && child !== duck.root),
    pip: [pip.root],
    duck: [duck.root],
  };
  // Back to front: stump, Pip, duck. What is behind a layer still hides its far side,
  // what comes in front of it is only a shadow.
  const order: Layer[] = ["stump", "pip", "duck"];
  for (const other of order) {
    if (other === layer) continue;
    const hides = order.indexOf(other) < order.indexOf(layer);
    parts[other].forEach((part) => part.traverse((object) => unseen(object, hides)));
  }
  table.updateMatrixWorld();
  renderer.render(scene, camera);
  const picture = document.createElement("canvas");
  picture.width = WIDTH;
  picture.height = HEIGHT;
  const pen = picture.getContext("2d")!;
  pen.imageSmoothingQuality = "high";
  pen.drawImage(renderer.domElement, 0, 0, WIDTH, HEIGHT);
  renderer.dispose();
  renderer.forceContextLoss();
  return picture;
}

function unseen(object: Object3D, hides: boolean) {
  if (!(object instanceof Mesh)) return;
  const material = (object.material as Material).clone();
  material.colorWrite = false;
  material.depthWrite = hides;
  object.material = material;
}

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** The part of a picture that is not empty. */
export function filled(picture: HTMLCanvasElement): Box {
  const { data, width, height } = picture.getContext("2d")!.getImageData(0, 0, picture.width, picture.height);
  const box = { left: width, top: height, right: 0, bottom: 0 };
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!data[(y * width + x) * 4 + 3]) continue;
      box.left = Math.min(box.left, x);
      box.right = Math.max(box.right, x + 1);
      box.top = Math.min(box.top, y);
      box.bottom = Math.min(DESK, Math.max(box.bottom, y + 1));
    }
  }
  return box;
}

/** A .webp file as a data address. */
export function cut(picture: HTMLCanvasElement, { left, top, right, bottom }: Box, quality: number): string {
  const part = document.createElement("canvas");
  part.width = right - left;
  part.height = bottom - top;
  part.getContext("2d")!.drawImage(picture, -left, -top);
  return part.toDataURL("image/webp", quality);
}

/** Where a part goes in the viewBox. */
export function place({ left, top, right, bottom }: Box) {
  return {
    x: left - (WIDTH - VIEW.width) / 2,
    y: top - (HEIGHT - VIEW.height) / 2,
    width: right - left,
    height: bottom - top,
  };
}
export { VIEW };
