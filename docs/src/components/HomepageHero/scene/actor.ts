import { CapsuleGeometry, Group, Mesh, TorusGeometry } from "three";
import { INK, egg, flat, group } from "./shapes";

export const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** A number that swings to its goal instead of jumping there. */
export class Spring {
  value: number;
  goal: number;
  speed = 0;
  constructor(start = 0, private stiffness = 120, private damping = 12) {
    this.value = this.goal = start;
  }
  step(seconds: number): number {
    this.speed += ((this.goal - this.value) * this.stiffness - this.speed * this.damping) * seconds;
    return (this.value += this.speed * seconds);
  }
  /** Is at its goal at once, and still. */
  settle() {
    this.value = this.goal;
    this.speed = 0;
  }
}

/** A mood is a few numbers. The springs do the acting. */
const MOODS = {
  happy: { lid: 1, tilt: 0, mouth: 1, ear: 0, lift: 0 },
  sleepy: { lid: 0, tilt: 0.3, mouth: 0.16, ear: 0.7, lift: -0.05 },
  amazed: { lid: 1.35, tilt: -0.1, mouth: 1.5, ear: -0.35, lift: 0.1 },
};
export type Mood = keyof typeof MOODS;

/** What both mascots share: a head that looks around, eyes that blink, a body that hops. */
export class Actor {
  root = new Group();
  protected body = new Group();
  /** Starts at 0: the first frame is always the same, and the picture before it shows that frame. */
  protected time = 0;
  protected talking = 0;
  protected face = {
    lid: new Spring(1, 200, 18),
    tilt: new Spring(0, 70, 9),
    mouth: new Spring(1, 180, 12),
    ear: new Spring(0, 90, 7),
    lift: new Spring(),
    yaw: new Spring(0, 60, 11),
    pitch: new Spring(0, 60, 11),
  };
  protected squash = new Spring(0, 260, 10);
  private blink = 2;
  private height = 0;
  private rise = 0;

  constructor(readonly head: Group, private eyes: Eye[]) {
    this.root.add(this.body);
    this.body.add(head);
    head.add(...eyes.map((eye) => eye.root));
    this.neck = head.position.y;
  }
  private neck: number;

  mood(name: Mood) {
    const { lid, tilt, mouth, ear, lift } = MOODS[name];
    this.face.lid.goal = lid;
    this.face.tilt.goal = tilt;
    this.face.mouth.goal = mouth;
    this.face.ear.goal = ear;
    this.face.lift.goal = lift;
  }
  look(yaw: number, pitch: number) {
    this.face.yaw.goal = clamp(yaw, -0.8, 0.8);
    this.face.pitch.goal = clamp(pitch, -0.45, 0.4);
  }
  hop(speed = 2.6) {
    if (this.height === 0) this.rise = speed;
  }
  squeeze() {
    this.squash.speed -= 5;
  }
  talk(seconds = 0.8) {
    this.talking = seconds;
  }
  /** Takes on the mood at once, without acting. */
  settle() {
    for (const spring of Object.values(this.face)) spring.settle();
  }
  step(seconds: number) {
    this.time += seconds;
    this.talking = Math.max(0, this.talking - seconds);
    for (const spring of Object.values(this.face)) spring.step(seconds);
    this.fall(seconds);

    const squash = clamp(this.squash.step(seconds), -0.35, 0.35);
    const breath = Math.sin(this.time * 2.2) * 0.012;
    this.body.scale.set(1 - squash * 0.5, 1 + squash + breath, 1 - squash * 0.5);
    const { yaw, pitch, tilt, lift, lid } = this.face;
    this.head.rotation.set(pitch.value, yaw.value, tilt.value * 0.6 + Math.sin(this.time * 1.3) * 0.015);
    this.head.position.y = this.neck + lift.value;

    this.blink -= seconds;
    if (this.blink < -0.13) this.blink = 1.5 + Math.random() * 4;
    for (const eye of this.eyes) eye.open(this.blink < 0 ? 0 : lid.value);
  }
  private fall(seconds: number) {
    if (this.height === 0 && this.rise <= 0) return;
    this.rise -= 13 * seconds;
    this.height = Math.max(0, this.height + this.rise * seconds);
    if (this.height === 0) {
      this.squash.speed -= Math.min(6, -this.rise * 1.3);
      this.rise = 0;
    }
    this.body.position.y = this.height;
  }
}

/** Open: a dark egg with a shine. Closed: a calm little curve. */
export class Eye {
  readonly root: Group;
  private ball: Group;
  private curve: Mesh;
  /** `tilt` leans it back, to lie flat on a round head. */
  constructor(x: number, y: number, z: number, tilt: number) {
    this.ball = group(0, 0, 0, egg([0.08, 0.12, 0.05], [0, 0, 0], flat(0x1d1715), 0), egg([0.024, 0.03, 0.02], [0.02, 0.045, 0.045], flat(0xffffff), 0));
    this.curve = new Mesh(new TorusGeometry(0.085, 0.02, 8, 16, Math.PI), flat(INK));
    this.curve.rotation.z = Math.PI;
    this.curve.position.set(0, 0.02, 0.05);
    this.root = group(x, y, z, this.ball, this.curve);
    this.root.rotation.set(-tilt, x * 1.5, 0);
  }
  open(amount: number) {
    this.ball.visible = amount > 0.25;
    this.curve.visible = !this.ball.visible;
    this.ball.scale.y = amount;
  }
}

/** A mouth line with round ends. */
export function lip(): Mesh {
  const mesh = new Mesh(new CapsuleGeometry(0.017, 0.3, 4, 8), flat(INK));
  mesh.rotation.z = Math.PI / 2;
  return mesh;
}
