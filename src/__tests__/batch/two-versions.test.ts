import { expect, it } from "vitest";
import { store } from "../..";
import { batch } from "../../batch";

it("jods up to 4.5 on the same page does not see the frames of this version", () => {
  // It reads `frame.sx.pc.sc` of each frame here, on every write to its stores.
  const hook = ((globalThis as any)[Symbol.for("jods.bh")] ??= { batchStack: [] });
  const s = store({ n: 0 });
  let frames;
  batch(s, () => {
    s.n = 1;
    frames = hook.batchStack.length;
  });
  expect(frames).toBe(0);
});
