import { expect, it } from "vitest";
import { json, store } from "../../..";

it("a subscriber that read nothing for a while still hears of what was replaced meanwhile", () => {
  const s = store({ b: { n: 1 } as any, other: 0 }), seen: string[] = [];
  let paused = false, runs = 0;
  s.subscribe(() => {
    runs++;
    if (!paused) seen.push(JSON.stringify(json(s).b));
  });
  paused = true;
  s.b = { n: 2 };
  s.b.more = 1;
  paused = false;
  s.b.n = 3;
  expect(seen).toEqual(['{"n":1}', '{"n":3,"more":1}']);
  expect(runs).toBe(4);
});
