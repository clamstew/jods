// The 3D header. This file and three.js load only on the homepage, after everything else.
import { Material, Mesh, MeshToonMaterial, Raycaster, Texture, Vector2, type Camera, type Object3D } from "three";
import { json, onUpdate } from "jods";
import type { Demo, Request } from "../demo";
import { Acorns } from "./acorns";
import { Spring, clamp } from "./actor";
import type { Duck } from "./duck";
import type { Squirrel } from "./squirrel";
import { Wheel } from "./wheel";
import { takePrepared } from "./ready";
import { createRenderer, createStage, dressDuck, dressPip } from "./stage";

/** Pixels to pull for one radian: about the width of a phone for a full turn. */
const PIXELS = 60;

/** Seconds that the first frame stands still, and seconds for the turn after it. */
const WAIT = 0.6;
const TURN = 2.6;

interface Options {
  ask: (request: Request) => void;
  /** The browser took the graphics card away. */
  lost: () => void;
  /** The first frame is drawn. It looks like the picture. */
  shown: () => void;
  /** The visitor turned the stump for the first time. */
  turned: () => void;
}

/** Draws the mascots in `host` and lets them follow the stores. Returns a function that removes it all. */
export function startScene(host: HTMLElement, demo: Demo, { ask, lost, shown, turned }: Options): () => void {
  const reused = takePrepared(host);
  const renderer = reused?.renderer ?? createRenderer();
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
  if (!reused) host.append(renderer.domElement);

  const { scene, camera, table, pip, duck, fit } = reused?.stage ?? createStage();
  const acorns = new Acorns(table, pip);
  const stopFollowing = follow(demo, pip, duck, acorns);
  // The stores may have changed before 3D was here. Start there, without acting it all again.
  pip.settle();
  duck.settle();
  const pointer = followPointer(host, camera, { pip: pip.root, duck: duck.root }, { ask, turned });
  let time = 0;

  const draw = (seconds: number, real = seconds) => {
    time += seconds;
    const playing = Math.max(0, time - WAIT);
    let lean = 0;
    if (playing) {
      lean = pointer.lean.step(seconds);
      pip.look(pointer.x * 0.9 - 0.1, pointer.y * 0.35);
      duck.look(pointer.x * 0.9 + 0.1, pointer.y * 0.35);
    }
    // One full turn on arrival, from rest to rest.
    const part = Math.min(1, playing / TURN);
    const arrival = Math.PI * 2 * part * part * part * (part * (part * 6 - 15) + 10);
    // Never quite still, and a little towards the pointer: that is what shows the depth.
    const sway = Math.sin(playing * 0.7) * 0.13 * Math.min(1, playing) + lean;
    table.rotation.y = arrival + sway + pointer.wheel.step(real);
    table.updateMatrixWorld();
    // Until then, not even a breath: the picture is still behind it.
    const step = playing ? seconds : 0;
    pip.step(step);
    duck.step(step);
    acorns.step(step);
    // After the first still frame, keep that buffer until WAIT ends. Extra redraws
    // during the handover can change a few canvas pixels while the picture is still up.
    if (drawn && !playing) return;
    renderer.render(scene, camera);
  };

  let drawn = false;
  let drawnWidth = 0;
  let drawnHeight = 0;
  function resize() {
    const { clientWidth: width, clientHeight: height } = host;
    if (!width || !height) return;
    // Same box during WAIT: keep the first still frame instead of drawing it again.
    if (drawn && time < WAIT && width === drawnWidth && height === drawnHeight) return;
    renderer.setSize(width, height, false);
    fit(width, height);
    if (drawn && time < WAIT) renderer.render(scene, camera);
    else draw(0);
    drawnWidth = width;
    drawnHeight = height;
    if (!drawn) shown();
    drawn = true;
  }
  // At once, not first when the observer calls: the first frame has the right size.
  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  const stopDrawing = drawWhileVisible(host, draw);
  renderer.domElement.addEventListener("webglcontextlost", lost);

  return () => {
    renderer.domElement.removeEventListener("webglcontextlost", lost);
    observer.disconnect();
    stopDrawing();
    stopFollowing();
    pointer.stop();
    scene.traverse(release);
    renderer.dispose();
    if (!renderer.getContext().isContextLost()) renderer.forceContextLoss();
    renderer.domElement.remove();
  };
}

/** The part that matters: bodies follow data. Nothing here is told what was clicked. */
function follow({ pip: data, duck: outfit, screen }: Demo, pip: Squirrel, duck: Duck, acorns: Acorns) {
  let before = json(data).acorns;
  // onUpdate calls back once right away. That sets the first pose, and nobody hops.
  let started = false;
  const stops = [
    onUpdate(data, () => {
      const now = json(data);
      dressPip(pip, now);
      if (now.acorns > before) acorns.feed(now.acorns - before);
      if (now.acorns < before) {
        acorns.sneeze(before);
        pip.hop(4);
        duck.squeeze();
      }
      before = now.acorns;
    }),
    onUpdate(outfit, () => {
      dressDuck(duck, json(outfit));
      if (started) duck.hop();
    }),
    onUpdate(screen, () => {
      const { typed, bubble } = json(screen);
      if (started && typed && !bubble) duck.type();
    }),
  ];
  started = true;
  return () => stops.forEach((stop) => stop());
}

/** Heads follow the mouse, but not a finger that scrolls. Pull or flick to spin the stump, tap a mascot to ask for something. */
function followPointer(host: HTMLElement, camera: Camera, targets: { pip: Object3D; duck: Object3D }, { ask, turned }: Pick<Options, "ask" | "turned">) {
  const state = { x: 0, y: 0, wheel: new Wheel(), lean: new Spring(0, 20, 9), stop };
  let start: PointerEvent | undefined;
  let last = 0;
  let spinning = false;
  let stopped = false;

  function place(event: PointerEvent) {
    const box = host.getBoundingClientRect();
    return new Vector2(((event.clientX - box.left) / box.width) * 2 - 1, 1 - ((event.clientY - box.top) / box.height) * 2);
  }
  function move(event: PointerEvent) {
    if (event.pointerType !== "touch") {
      const { x, y } = place(event);
      state.x = clamp(x, -1, 1);
      state.y = clamp(-y, -1, 1);
      state.lean.goal = state.x * 0.22;
    }
    if (!start || event.pointerId !== start.pointerId) return;
    // The button went up where the page could not see it, for example over a menu.
    if (event.pointerType === "mouse" && !event.buttons) {
      start = undefined;
      state.wheel.release();
      return;
    }
    const pulled = Math.abs(event.clientX - start.clientX);
    // A finger that starts up or down scrolls the page. Once it spins, it may go anywhere.
    if (!spinning) {
      spinning = pulled > 4 && pulled > Math.abs(event.clientY - start.clientY);
      if (!spinning) {
        last = event.clientX;
        return;
      }
    }
    state.wheel.pull((event.clientX - last) / PIXELS);
    last = event.clientX;
    if (pulled > 30) turned();
  }
  function down(event: PointerEvent) {
    if (!event.isPrimary || event.button || event.ctrlKey) return;
    start = event;
    last = event.clientX;
    // A tap that stops the wheel is not a tap on a mascot.
    stopped = Math.abs(state.wheel.speed) > 1;
    spinning = false;
    state.wheel.hold();
  }
  function up(event: PointerEvent) {
    if (!start || event.pointerId !== start.pointerId) return;
    const moved = Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY);
    start = undefined;
    state.wheel.release();
    if (spinning || stopped || moved >= 6 || event.type !== "pointerup") return;
    const ray = new Raycaster();
    ray.setFromCamera(place(event), camera);
    if (ray.intersectObject(targets.pip).length) ask("feed");
    else if (ray.intersectObject(targets.duck).length) ask("hoodie");
  }
  host.addEventListener("pointerdown", down);
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
  window.addEventListener("pointercancel", up);
  function stop() {
    host.removeEventListener("pointerdown", down);
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    window.removeEventListener("pointercancel", up);
  }
  return state;
}

/** Calls `draw` for each frame, but not off screen or in a hidden tab. `real` is for what must take equally long on a slow device. */
function drawWhileVisible(host: HTMLElement, draw: (seconds: number, real: number) => void) {
  let frame = 0;
  let last = 0;
  let onScreen = false;
  const tick = (now: number) => {
    const seconds = (now - last) / 1000;
    draw(Math.min(0.033, seconds), Math.min(0.25, seconds));
    last = now;
    frame = requestAnimationFrame(tick);
  };
  const update = () => {
    cancelAnimationFrame(frame);
    last = performance.now();
    if (onScreen && !document.hidden) frame = requestAnimationFrame(tick);
  };
  const observer = new IntersectionObserver((entries) => {
    onScreen = entries[entries.length - 1].isIntersecting;
    update();
  });
  observer.observe(host);
  document.addEventListener("visibilitychange", update);
  return () => {
    onScreen = false;
    update();
    observer.disconnect();
    document.removeEventListener("visibilitychange", update);
  };
}

/** Gives the memory on the graphics card back. */
function release(object: Object3D) {
  if (!(object instanceof Mesh)) return;
  object.geometry.dispose();
  const { material } = object as { material: Material };
  if ("map" in material && material.map instanceof Texture) material.map.dispose();
  if (material instanceof MeshToonMaterial) material.gradientMap?.dispose();
  material.dispose();
}
