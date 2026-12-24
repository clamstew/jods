// The set: light, camera, stump and mascots in their first pose.
// The homepage plays on it, and scripts/duck-pictures takes the pictures of it.
import {
  CircleGeometry, CylinderGeometry, DirectionalLight, Group, HemisphereLight, Mesh, PCFSoftShadowMap,
  PerspectiveCamera, Scene, WebGLRenderer,
} from "three";
import { CHEEKS } from "../demo";
import { Duck } from "./duck";
import { painting, solid, toon } from "./shapes";
import { Squirrel } from "./squirrel";

const CLOTH: Record<string, number> = { slate: 0x535d75, teal: 0x0f7f92, violet: 0x7c3aed };

/** What always fits in the box, in hundredths. FlatPicture has the same viewBox. */
export const VIEW = { width: 1480, height: 840 };

export function createStage() {
  const scene = new Scene();
  const camera = new PerspectiveCamera(24, 1, 0.1, 60);
  // The tail needs more room than the duck.
  camera.position.set(-0.22, 2.78, 8.4);
  camera.lookAt(-0.22, 1.32, 0);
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

  /** Fits VIEW in the box, centered, like an <svg> does. A moving camera would change the perspective. */
  function fit(width: number, height: number) {
    camera.aspect = width / height;
    camera.zoom = Math.min(1, (camera.aspect * VIEW.height) / VIEW.width);
    camera.updateProjectionMatrix();
  }
  return { scene, camera, table, pip, duck, fit };
}

export function createRenderer(): WebGLRenderer {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  return renderer;
}

/** Bodies swing to what the data says. */
export function dressPip(pip: Squirrel, { mood, acorns }: { mood: string; acorns: number }) {
  pip.mood(acorns > CHEEKS ? "amazed" : mood === "sleepy" ? "sleepy" : "happy");
  pip.cheeks.goal = Math.min(1, acorns / (CHEEKS + 1));
}
export function dressDuck(duck: Duck, { hood, hoodie }: { hood: boolean; hoodie: string }) {
  duck.hoodUp.goal = hood ? 1 : 0;
  duck.cloth.color.set(CLOTH[hoodie]);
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
