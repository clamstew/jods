import { CylinderGeometry, Group, SphereGeometry, Vector3 } from "three";
import { clamp } from "./actor";
import { egg, solid, toon } from "./shapes";
import type { Squirrel } from "./squirrel";

const SIZE = 0.21;
const cap = new SphereGeometry(1, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.5);
const stalk = new CylinderGeometry(0.1, 0.14, 0.4, 8);

function acorn(): Group {
  const top = solid(cap, toon(0x7a4a2b), 0.028);
  top.scale.set(0.98, 0.72, 0.98);
  top.position.y = 0.22;
  const stem = solid(stalk, toon(0x7a4a2b), 0.028);
  stem.position.y = 1.05;
  const all = new Group();
  all.add(egg([0.8, 1, 0.8], [0, 0, 0], toon(0xd98b3a), 0.028), top, stem);
  all.scale.setScalar(SIZE);
  return all;
}

interface Flying {
  nut: Group;
  age: number;
  /** Set for an acorn that was sneezed out. Without it, the acorn falls into the mouth. */
  speed?: Vector3;
}

/** Acorns in the air: into Pip, or all of them out again. */
export class Acorns {
  private flying: Flying[] = [];
  constructor(private table: Group, private pip: Squirrel) {}

  feed(count: number) {
    for (let i = 0; i < count; i++) this.add({ nut: acorn(), age: -0.09 * i });
  }
  sneeze(count: number) {
    for (let i = 0; i < count; i++) {
      const angle = 0.5 + (Math.random() - 0.5) * 2;
      const push = 2 + Math.random() * 2.5;
      const speed = new Vector3(Math.sin(angle) * push, 2.5 + Math.random() * 3, Math.cos(angle) * push);
      const nut = acorn();
      nut.position.copy(this.mouth());
      this.add({ nut, age: 0, speed });
    }
  }
  step(seconds: number) {
    for (const one of [...this.flying]) {
      one.age += seconds;
      if (one.speed) this.fly(one.nut, one.speed, seconds);
      else this.fallIn(one);
      if (one.age > 4) this.remove(one);
    }
  }

  private add(one: Flying) {
    if (!one.speed) one.nut.position.y = 99;
    this.table.add(one.nut);
    this.flying.push(one);
  }
  private remove(one: Flying) {
    this.table.remove(one.nut);
    this.flying.splice(this.flying.indexOf(one), 1);
  }
  private mouth(): Vector3 {
    return this.table.worldToLocal(this.pip.head.localToWorld(new Vector3(0, 0.12, 0.72)));
  }
  private fallIn(one: Flying) {
    const part = clamp(one.age / 0.55, 0, 1);
    const left = 1 - part;
    one.nut.position.copy(this.mouth()).add(new Vector3(left * 0.6, (1 - part * part) * 3, left * 0.5));
    one.nut.rotation.set(one.age * 6, 0, one.age * 3);
    if (part < 1) return;
    this.pip.squeeze();
    this.pip.talk(0.25);
    this.remove(one);
  }
  private fly(nut: Group, speed: Vector3, seconds: number) {
    speed.y -= 11 * seconds;
    nut.position.addScaledVector(speed, seconds);
    nut.rotation.x += 6 * seconds;
    nut.rotation.z += 4 * seconds;
    const onTable = Math.hypot(nut.position.x, nut.position.z) < 2.2;
    if (onTable && nut.position.y < SIZE && speed.y < 0) {
      nut.position.y = SIZE;
      speed.set(speed.x * 0.8, speed.y * -0.5, speed.z * 0.8);
    }
  }
}
