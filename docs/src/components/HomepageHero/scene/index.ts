// The 3D header. This file and three.js load only on the homepage, after everything else.
import {
  CircleGeometry, CylinderGeometry, DirectionalLight, Group, HemisphereLight, Material, Mesh, MeshToonMaterial,
  PCFSoftShadowMap, PerspectiveCamera, Raycaster, Scene, Texture, Vector2, WebGLRenderer, type Object3D,
} from "three";
import { json, onUpdate } from "jods";
import { CHEEKS, type Demo, type Request } from "../demo";
import { Acorns } from "./acorns";
import { Spring, clamp, type Mood } from "./actor";
import { Duck } from "./duck";
import { painting, solid, toon } from "./shapes";
import { Squirrel } from "./squirrel";

const CLOTH: Record<string, number> = { slate: 0x535d75, teal: 0x0f7f92, violet: 0x7c3aed };

interface Options {
  ask: (request: Request) => void;
  /** The browser took the graphics card away. */
  lost: () => void;
  /** The visitor turned the stump for the first time. */
  turned: () => void;
}

/** Draws the mascots in `host` and lets them follow the stores. Returns a function that removes it all. */
export function startScene(host: HTMLElement, demo: Demo, { ask, lost, turned }: Options): () => void {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  host.append(renderer.domElement);

  const scene = new Scene();
  const camera = new PerspectiveCamera(24, 1, 0.1, 60);
  const table = stump();
  const pip = new Squirrel();
  const duck = new Duck();
  // A little above the wood, so the outline under the feet shows.
  pip.root.position.set(-1.12, 0.07, 0);
  pip.root.rotation.y = 0.45;
  duck.root.position.set(1.12, 0.07, -0.1);
  duck.root.rotation.y = -0.48;
  table.add(pip.root, duck.root);
  scene.add(table, ...lights());
  const acorns = new Acorns(table, pip);

  const stopFollowing = follow(demo, pip, duck, acorns);
  const pointer = followPointer(host, camera, { pip: pip.root, duck: duck.root }, { ask, turned });
  // One full turn on arrival: it starts and ends like the flat picture.
  const arrival = new Spring(0, 9, 5.4);
  arrival.goal = Math.PI * 2;
  let time = 0;

  const draw = (seconds: number) => {
    time += seconds;
    // Never quite still, and a little towards the pointer: that is what shows the depth.
    const sway = Math.sin(time * 0.7) * 0.13 + pointer.lean.step(seconds);
    table.rotation.y = arrival.step(seconds) + sway + pointer.turn.step(seconds);
    table.updateMatrixWorld();
    pip.look(pointer.x * 0.9 - 0.1, pointer.y * 0.35);
    duck.look(pointer.x * 0.9 + 0.1, pointer.y * 0.35);
    pip.step(seconds);
    duck.step(seconds);
    acorns.step(seconds);
    renderer.render(scene, camera);
  };
  const stopDrawing = drawWhileVisible(host, draw);

  const resize = new ResizeObserver(() => {
    const { clientWidth: width, clientHeight: height } = host;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // Both mascots fit, whatever the shape of the box.
    const distance = Math.max(8.4, 14.8 / camera.aspect);
    // The tail needs more room than the duck.
    camera.position.set(-0.22, 1.35 + distance * 0.17, distance);
    camera.lookAt(-0.22, 1.32, 0);
    camera.updateProjectionMatrix();
    draw(0);
  });
  resize.observe(host);
  renderer.domElement.addEventListener("webglcontextlost", lost);

  return () => {
    renderer.domElement.removeEventListener("webglcontextlost", lost);
    resize.disconnect();
    stopDrawing();
    stopFollowing();
    pointer.stop();
    scene.traverse(release);
    renderer.dispose();
    renderer.forceContextLoss();
    renderer.domElement.remove();
  };
}

/** The part that matters: bodies follow data. Nothing here is told what was clicked. */
function follow({ pip: data, duck: outfit, screen }: Demo, pip: Squirrel, duck: Duck, acorns: Acorns) {
  let before = json(data).acorns;
  let dressed = false;
  const stops = [
    onUpdate(data, () => {
      const { acorns: now, mood } = json(data);
      pip.mood(now > CHEEKS ? "amazed" : (mood as Mood));
      pip.cheeks.goal = Math.min(1, now / (CHEEKS + 1));
      if (now > before) acorns.feed(now - before);
      if (now < before) {
        acorns.sneeze(before);
        pip.hop(4);
        duck.squeeze();
      }
      before = now;
    }),
    onUpdate(outfit, () => {
      const { hood, hoodie } = json(outfit);
      duck.hoodUp.goal = hood ? 1 : 0;
      duck.cloth.color.set(CLOTH[hoodie]);
      if (dressed) duck.hop();
      dressed = true;
    }),
    onUpdate(screen, () => {
      const { typed, bubble } = json(screen);
      if (typed && !bubble) duck.type();
    }),
  ];
  return () => stops.forEach((stop) => stop());
}

/** Heads follow the pointer. Drag to turn the stump, tap a mascot to ask for something. */
function followPointer(host: HTMLElement, camera: PerspectiveCamera, targets: { pip: Object3D; duck: Object3D }, { ask, turned }: Pick<Options, "ask" | "turned">) {
  const state = { x: 0, y: 0, turn: new Spring(0, 60, 7), lean: new Spring(0, 20, 9), stop };
  let start: PointerEvent | undefined;

  function place(event: PointerEvent) {
    const box = host.getBoundingClientRect();
    return new Vector2(((event.clientX - box.left) / box.width) * 2 - 1, 1 - ((event.clientY - box.top) / box.height) * 2);
  }
  function move(event: PointerEvent) {
    const { x, y } = place(event);
    state.x = clamp(x, -1, 1);
    state.y = clamp(-y, -1, 1);
    state.lean.goal = state.x * 0.22;
    if (!start) return;
    const pulled = event.clientX - start.clientX;
    // Far enough to see their backs.
    state.turn.goal = clamp(pulled / 110, -Math.PI, Math.PI);
    if (Math.abs(pulled) > 30) turned();
  }
  function down(event: PointerEvent) {
    start = event;
  }
  function up(event: PointerEvent) {
    const tapped = start && Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY) < 6 && event.type === "pointerup";
    start = undefined;
    state.turn.goal = 0;
    if (!tapped) return;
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

/** Calls `draw` for each frame, but not off screen or in a hidden tab. */
function drawWhileVisible(host: HTMLElement, draw: (seconds: number) => void) {
  let frame = 0;
  let last = 0;
  let onScreen = false;
  const tick = (now: number) => {
    draw(Math.min(0.033, (now - last) / 1000));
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

function lights() {
  const sun = new DirectionalLight(0xffffff, 2.3);
  sun.position.set(-3, 7, 5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -0.002;
  const { camera } = sun.shadow;
  camera.left = camera.bottom = -4;
  camera.right = camera.top = 4;
  return [new HemisphereLight(0xffffff, 0xffe2c0, 1.35), sun];
}

function stump(): Group {
  const map = painting(512, 512, (pen) => {
    pen.fillStyle = "#f6cf95";
    pen.fillRect(0, 0, 512, 512);
    pen.lineWidth = 5;
    pen.strokeStyle = "#dba965";
    for (let radius = 26; radius < 250; radius += 31) {
      pen.beginPath();
      pen.ellipse(256, 256, radius * 1.03, radius * 0.97, radius, 0, Math.PI * 2);
      pen.stroke();
    }
  });
  const bark = solid(new CylinderGeometry(2.2, 2.35, 0.7, 56), toon(0x8a5a35), 0.045);
  bark.position.y = -0.37;
  const top = toon(0xffffff);
  top.map = map;
  const rings = new Mesh(new CircleGeometry(2.09, 56), top);
  rings.rotation.x = -Math.PI / 2;
  rings.position.y = 0.002;
  rings.receiveShadow = true;
  const table = new Group();
  table.add(bark, rings);
  return table;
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
