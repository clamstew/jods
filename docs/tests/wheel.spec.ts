import { expect, test } from "@playwright/test";
import { Wheel } from "../src/components/HomepageHero/scene/wheel";

const FULL = Math.PI * 2;
const FRAME = 1 / 60;
const run = (wheel: Wheel, seconds: number) => {
  for (let t = 0; t < seconds; t += FRAME) wheel.step(FRAME);
};
/** Pull at `speed` radians in a second for a while, then let go. */
function flick(speed: number, seconds = 0.15) {
  const wheel = new Wheel();
  wheel.hold();
  for (let t = 0; t < seconds; t += FRAME) {
    wheel.pull(speed * FRAME);
    wheel.step(FRAME);
  }
  wheel.release();
  return wheel;
}

test("follows the hand without a limit", () => {
  const wheel = new Wheel();
  wheel.hold();
  wheel.pull(20);
  expect(wheel.step(FRAME)).toBe(20);
  run(wheel, 5);
  expect(wheel.angle).toBe(20);
});

for (const speed of [18, -18]) test(`a flick at ${speed} spins on, more than once round, and stops with the front to you`, () => {
  const wheel = flick(speed);
  const start = wheel.angle;
  run(wheel, 12);
  expect(Math.abs(wheel.angle - start)).toBeGreaterThan(FULL);
  expect(Math.sign(wheel.angle)).toBe(Math.sign(speed));
  expect(Math.abs(wheel.angle / FULL - Math.round(wheel.angle / FULL))).toBeLessThan(0.001);
});

test("does not jump when it is let go", () => {
  const wheel = flick(15);
  let before = wheel.speed;
  for (let i = 0; i < 300; i++) {
    wheel.step(FRAME);
    expect(Math.abs(wheel.speed - before)).toBeLessThan(0.7);
    before = wheel.speed;
  }
});

test("a hand that rests before it lets go does not flick", () => {
  const wheel = new Wheel();
  wheel.hold();
  wheel.pull(1.5);
  run(wheel, 1);
  wheel.release();
  run(wheel, 10);
  expect(Math.abs(wheel.angle)).toBeLessThan(0.001);
});

test("a flick between two frames counts, and a hand stops a wheel that spins", () => {
  const wheel = new Wheel();
  wheel.hold();
  wheel.pull(0.5);
  wheel.release();
  wheel.step(FRAME);
  expect(wheel.speed).toBeGreaterThan(5);
  wheel.hold();
  run(wheel, 1);
  expect(Math.abs(wheel.speed)).toBeLessThan(0.01);
});

test("a slow device sees the same spin", () => {
  const [fast, slow] = [flick(12), flick(12)];
  for (let i = 0; i < 180; i++) fast.step(1 / 60);
  for (let i = 0; i < 30; i++) slow.step(1 / 10);
  expect(slow.angle).toBeCloseTo(fast.angle, 1);
});

test("one still frame before the hand lets go does not end a flick on a slow device", () => {
  const wheel = new Wheel();
  wheel.hold();
  for (let i = 0; i < 3; i++) {
    wheel.pull(1);
    wheel.step(0.1);
  }
  wheel.step(0.1);
  wheel.release();
  expect(wheel.speed).toBeGreaterThan(3);
});
