const FULL = Math.PI * 2;
/** How fast it slows down. Lower: it spins for longer. */
const BRAKE = 1.3;
/** Radians in a second. Faster than this is only a blur. */
const TOP_SPEED = 22;

/** A wheel to pull or flick. When let go, it keeps its speed, slows down, and stops with the front to you. */
export class Wheel {
  angle = 0;
  speed = 0;
  private held = false;
  private pulled = 0;
  private stop = 0;

  hold() {
    this.held = true;
  }

  pull(angle: number) {
    this.angle += angle;
    this.pulled += angle;
  }

  release() {
    this.held = false;
  }

  step(seconds: number) {
    if (!seconds) return this.angle;
    if (this.held || this.pulled) {
      // The speed of the last moments: who stops first and then lets go does not flick.
      const speed = this.pulled / seconds;
      this.speed += (speed - this.speed) * Math.min(0.5, seconds * 20);
      this.speed = Math.max(-TOP_SPEED, Math.min(TOP_SPEED, this.speed));
      this.pulled = 0;
      // The front that is nearest to where it would come to rest.
      this.stop = FULL * Math.round((this.angle + this.speed / BRAKE) / FULL);
      return this.angle;
    }
    // A spring that does not swing back, solved for this step. It starts at the speed of the flick.
    const left = this.angle - this.stop;
    const push = this.speed + BRAKE * left;
    const fade = Math.exp(-BRAKE * seconds);
    this.angle = this.stop + (left + push * seconds) * fade;
    this.speed = (this.speed - BRAKE * push * seconds) * fade;
    return this.angle;
  }
}
