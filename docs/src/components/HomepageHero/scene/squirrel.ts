import { BoxGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, PlaneGeometry, SphereGeometry } from "three";
import { Actor, Eye, Spring, clamp, lip } from "./actor";
import { BRACES } from "./letters";
import { INK, egg, flat, group, painting, solid, toon, tube } from "./shapes";

const SIDES = [-1, 1];

/** Pip. Faces the viewer, stands on y = 0, about 2.4 tall. */
export class Squirrel extends Actor {
  /** 0 is empty, 1 is far too many acorns. */
  cheeks = new Spring(0, 160, 9);
  private cheekBalls: Mesh[];
  private ears: Group[];
  private mouth: Group;
  private tail: Group;

  constructor() {
    super(group(0, 1.42, 0.06), [new Eye(-0.25, 0.36, 0.585, 0.17), new Eye(0.25, 0.36, 0.585, 0.17)]);
    const fur = toon(0xd2622a);
    const inner = toon(0xa8481d);
    const nose = flat(0x1d1715);

    this.tail = group(-0.3, 0.25, -0.35, solid(tube(TAIL, 48, 24), fur));
    this.body.add(this.tail, egg([0.6, 0.74, 0.54], [0, 0.76, 0], fur));
    for (const x of SIDES) {
      this.body.add(
        egg([0.29, 0.36, 0.36], [x * 0.42, 0.36, 0.14], fur),
        egg([0.19, 0.12, 0.31], [x * 0.36, 0.11, 0.46], fur),
        solid(tube([[x * 0.4, 1.1, 0.05, 0.02], [x * 0.5, 1.0, 0.12, 0.15], [x * 0.58, 0.78, 0.36, 0.15], [x * 0.45, 0.68, 0.76, 0.12]], 18, 14), fur),
        egg([0.15, 0.15, 0.15], [x * 0.4, 0.68, 0.86], fur)
      );
    }

    this.head.add(
      egg([0.66, 0.6, 0.58], [0, 0.26, 0.04], fur),
      egg([0.3, 0.2, 0.2], [0, 0.11, 0.52], fur, 0),
      egg([0.105, 0.075, 0.07], [0, 0.22, 0.71], nose, 0),
      egg([0.03, 0.02, 0.02], [-0.03, 0.25, 0.77], flat(0xffffff), 0)
    );
    this.cheekBalls = SIDES.map((x) => egg([0.26, 0.24, 0.24], [x * 0.3, 0.1, 0.36], fur));
    this.ears = SIDES.map((x) =>
      group(x * 0.42, 0.7, -0.04, egg([0.19, 0.31, 0.11], [0, 0.17, 0], fur), egg([0.095, 0.19, 0.05], [0, 0.16, 0.085], inner, 0))
    );
    this.mouth = smile();
    this.head.add(...this.cheekBalls, ...this.ears, this.mouth);
    this.body.add(block());
  }

  override settle() {
    super.settle();
    this.cheeks.settle();
  }
  override step(seconds: number) {
    super.step(seconds);
    const { mouth, ear } = this.face;
    const full = this.cheeks.step(seconds);
    this.cheekBalls.forEach((cheek, i) => {
      cheek.scale.set(0.26 + full * 0.24, 0.24 + full * 0.2, 0.24 + full * 0.17);
      cheek.position.x = SIDES[i] * (0.3 + full * 0.2);
    });
    this.ears.forEach((one, i) => {
      one.rotation.set(-ear.value * 0.35, 0, SIDES[i] * (-0.2 - ear.value * 0.75) + Math.sin(this.time * 1.7 + i * 2) * 0.03);
    });
    // Full cheeks would cover the mouth.
    this.mouth.position.z = 0.665 + clamp(full, 0, 1) * 0.08;
    const chatter = this.talking ? Math.sin(this.time * 26) * 0.35 : 0;
    this.mouth.scale.set(0.75 + clamp(mouth.value, 0, 1.6) * 0.25, Math.max(0.08, mouth.value + chatter), 1);
    this.tail.rotation.set(Math.sin(this.time * 1.1) * 0.03 - this.squash.value * 0.4, 0.35, Math.sin(this.time * 1.5) * 0.05);
  }
}

/** One fat S. Every bend is wider than the tail is thick, or the tail would fold into itself. */
const TAIL: Parameters<typeof tube>[0] = [
  [0, 0, 0.15, 0.2],
  [-0.12, 0.25, -0.25, 0.36],
  [-0.3, 0.85, -0.5, 0.47],
  [-0.42, 1.45, -0.55, 0.43],
  [-0.55, 1.95, -0.62, 0.32],
  [-0.82, 2.24, -0.7, 0.17],
  [-1.12, 2.26, -0.76, 0.02],
];

function smile(): Group {
  const half = new SphereGeometry(1, 28, 14, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
  const inside = new Mesh(half, new MeshBasicMaterial({ color: 0x2a120d, side: DoubleSide }));
  inside.scale.set(0.17, 0.2, 0.09);
  const line = lip();
  line.position.z = 0.075;
  const mouth = group(0, 0.1, 0.665, inside, line, egg([0.09, 0.055, 0.04], [0.01, -0.125, 0.045], flat(0xe8743c), 0));
  mouth.rotation.x = 0.18;
  return mouth;
}

/** The orange block with the braces. */
function block(): Group {
  const map = painting(256, 256, (pen) => {
    pen.fillStyle = "#ee8a2c";
    pen.fillRect(0, 0, 256, 256);
    pen.fillStyle = "#fff6e6";
    pen.fill(new Path2D(BRACES));
  });
  // An ink block with a colored card on each side you can see, so every edge is a drawn line.
  const half = 0.28;
  const card = new PlaneGeometry(0.51, 0.51);
  const front = new Mesh(card, new MeshBasicMaterial({ map }));
  front.position.z = half + 0.002;
  const top = new Mesh(card, flat(0xf9a94f));
  top.rotation.x = -Math.PI / 2;
  top.position.y = half + 0.002;
  const sides = SIDES.map((x) => {
    const side = new Mesh(card, flat(0xcf6f1d));
    side.rotation.y = (x * Math.PI) / 2;
    side.position.x = x * (half + 0.002);
    return side;
  });
  const all = group(0, 0.72, 0.68, solid(new BoxGeometry(half * 2, half * 2, half * 2), flat(INK), 0.01), front, top, ...sides);
  all.rotation.y = 0.2;
  return all;
}
