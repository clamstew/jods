import { Group, Mesh, MeshBasicMaterial, PlaneGeometry, SphereGeometry, TorusGeometry } from "three";
import { Actor, Eye, Spring, clamp } from "./actor";
import { JODS } from "./letters";
import { INK, box, egg, flat, group, painting, solid, toon, tube } from "./shapes";

const SIDES = [-1, 1];

/** Dewey. Faces the viewer, stands on y = 0, about 2.4 tall. */
export class Duck extends Actor {
  cloth = toon(0x535d75);
  /** 1 is on, 0 is off. */
  hoodUp = new Spring(1, 90, 10);
  private typing = 0;
  private hood: Group;
  private tuft: Group;
  private jaw: Group;
  private arms: Group[];

  constructor() {
    super(group(0, 1.4, 0.02), [new Eye(-0.24, 0.49, 0.6, 0.3), new Eye(0.24, 0.49, 0.6, 0.3)]);
    const { cloth } = this;
    const skin = toon(0x85513a);
    const bill = toon(0xf5892b);

    const tail = egg([0.3, 0.6, 0.13], [0.35, 0.62, -0.55], toon(0x6b3f2d));
    tail.rotation.set(-0.5, 0, -0.75);
    this.body.add(tail, egg([0.7, 0.8, 0.6], [0, 0.78, -0.02], cloth));
    for (const x of SIDES) {
      this.body.add(
        egg([0.3, 0.3, 0.46], [x * 0.44, 0.28, 0.24], cloth),
        egg([0.2, 0.1, 0.24], [x * 0.5, 0.1, 0.72], bill),
        solid(tube([[x * 0.2, 1.22, 0.55, 0.03], [x * 0.23, 1.05, 0.63, 0.03], [x * 0.21, 0.88, 0.64, 0.035]], 8, 8), toon(0xfff1dc), 0.02)
      );
    }

    const feathers = [-0.35, 0, 0.35].map((lean) => {
      const feather = egg([0.05, 0.16, 0.05], [lean * 0.25, 0.08, 0], skin, 0.026);
      feather.rotation.z = -lean;
      return feather;
    });
    this.tuft = group(0, 0.86, 0.08, ...feathers);
    this.hood = hood(cloth);
    this.jaw = group(0, 0.17, 0.54, egg([0.31, 0.07, 0.32], [0, -0.02, 0.18], toon(0xcf5f1b)));
    const beak = egg([0.4, 0.115, 0.42], [0, 0.24, 0.78], bill);
    beak.rotation.x = 0.1;
    this.head.add(egg([0.58, 0.58, 0.55], [0, 0.32, 0.1], skin), this.tuft, this.hood, this.jaw, beak);
    for (const x of SIDES) this.head.add(egg([0.028, 0.02, 0.03], [x * 0.09, 0.34, 0.92], flat(INK), 0));

    this.arms = SIDES.map((x) =>
      group(
        x * 0.58, 1.0, 0.1,
        solid(tube([[x * -0.12, 0.12, -0.08, 0.02], [0, 0, 0, 0.18], [x * 0.12, -0.32, 0.22, 0.17], [x * -0.14, -0.44, 0.6, 0.15]], 18, 14), cloth),
        egg([0.13, 0.1, 0.15], [x * -0.18, -0.45, 0.72], skin)
      )
    );
    this.body.add(...this.arms);
    this.root.add(laptop());
  }

  type() {
    this.typing = 0.3;
  }
  override settle() {
    super.settle();
    this.hoodUp.settle();
  }
  override step(seconds: number) {
    super.step(seconds);
    this.typing = Math.max(0, this.typing - seconds);
    const up = clamp(this.hoodUp.step(seconds), 0, 1.15);
    const down = 1 - up;
    this.hood.rotation.x = -down * 1.75;
    this.hood.scale.setScalar(1 - down * 0.28);
    this.hood.position.set(0, -0.1 - down * 0.16, -0.2 - down * 0.26);
    this.tuft.visible = up < 0.6;
    this.jaw.rotation.x = 0.06 + clamp(this.face.mouth.value - 1, 0, 1) * 0.5 + (this.talking ? Math.abs(Math.sin(this.time * 15)) * 0.45 : 0);
    this.arms.forEach((arm, i) => {
      arm.rotation.x = this.typing ? Math.sin(this.time * 30 + i * 3) * 0.09 : 0;
    });
  }
}

/** A shell round the back of the head and a thick rim round the face. */
function hood(cloth: ReturnType<typeof toon>): Group {
  const shell = solid(new SphereGeometry(0.72, 36, 24, 0, Math.PI * 2, 0, Math.PI * 0.62), cloth);
  shell.rotation.x = -Math.PI / 2;
  shell.position.set(0, 0.42, 0.32);
  shell.scale.set(0.98, 1.02, 1.03);
  const rim = solid(new TorusGeometry(0.6, 0.115, 16, 44), cloth);
  rim.position.set(0, 0.42, 0.53);
  rim.scale.set(1, 1.05, 1);
  return group(0, -0.1, -0.2, shell, rim);
}

function laptop(): Group {
  const metal = toon(0x4a5266);
  const map = painting(440, 280, (pen) => {
    pen.fillStyle = "#fff1dc";
    pen.fill(new Path2D(JODS));
  });
  const name = new Mesh(new PlaneGeometry(1.1, 0.7), new MeshBasicMaterial({ map, transparent: true }));
  name.position.set(0, 0.42, 0.075);
  const plate = solid(box(1.24, 0.84, 0.07, 0.03), metal);
  plate.position.y = 0.42;
  const lid = group(0, 0.05, 0.4, plate, name);
  lid.rotation.x = 0.22;
  return group(0, 0.06, 1.12, solid(box(1.24, 0.09, 0.82, 0.04), metal), lid);
}
