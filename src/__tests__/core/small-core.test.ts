// Faults that an independent check found in the small core, and one that came up while fixing them.
import { expect, it, vi } from "vitest";
import { store, computed } from "../../index";
import { batch } from "../../batch";
import { json } from "../../json";
import { JodsElement } from "../../element";
import { html } from "../../html";

it("a computed value that throws inside a subscriber stops nobody", () => {
  const s = store<any>({ user: { name: "Ann" }, x: 1 }), other = store({ n: 0 }), title: string[] = [], seen: number[] = [];
  s.hi = computed(() => "Hi " + s.user.name);
  s.subscribe(() => {
    try {
      title.push(s.hi);
    } catch {
      title.push("-");
    }
  });
  other.subscribe(() => seen.push(other.n));
  s.user = null;
  other.n = 1;
  s.user = { name: "Ann" };
  s.x = 2;
  expect(title).toEqual(["Hi Ann", "-", "Hi Ann"]);
  expect(seen).toEqual([0, 1]);
});

it("a write elsewhere does not run or check a computed value over a long list", () => {
  const s = store({ q: "", rows: Array.from({ length: 1000 }, (_, i) => ({ n: i })) });
  let runs = 0, seen = "";
  const total = computed(() => (runs++, s.rows.reduce((sum, r) => sum + r.n, 0)));
  s.subscribe(() => void (seen = s.q + total()));
  const get = vi.spyOn(Reflect, "get");
  s.q = "a";
  expect(get.mock.calls.length).toBeLessThan(20);
  get.mockRestore();
  expect([seen, runs]).toEqual(["a499500", 1]);
  s.rows[999].n = 0;
  expect([seen, runs]).toEqual(["a498501", 2]);
});

it("a subscriber that changes what it reads stops, and says so", () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {}), s = store({ go: 0, n: 0 });
  s.subscribe(() => void (s.go && s.n++));
  s.go = 1;
  expect(s.n).toBeLessThanOrEqual(100);
  expect(error).toHaveBeenCalledTimes(1);
  error.mockRestore();
});

it("more than a thousand subscribers all hear of one write", () => {
  const s = store({ n: 0 }), seen = Array(1500).fill(0);
  seen.forEach((_, i) => s.subscribe(() => void (seen[i] = s.n)));
  s.n = 1;
  expect(seen.every((n) => n === 1)).toBe(true);
});

it("json() gives the same objects for parts that did not change", () => {
  const s = store<any>({ a: 1, rows: [{ n: 1 }, { n: 2 }], u: { v: undefined } }), one = json(s) as any;
  s.rows[0].n = 5;
  const two = json(s) as any;
  expect(one.rows[0].n).toBe(1);
  expect(two.rows[0]).toEqual({ n: 5 });
  expect(two.rows[1]).toBe(one.rows[1]);
  expect(two.u).toBe(one.u);
  expect(json(s)).toBe(two);
  delete s.u.v;
  expect("v" in (json(s) as any).u).toBe(false);
});

it("an element shows a computed value that a subscriber read before", async () => {
  const s = store<any>({ n: 1 });
  s.double = computed(() => s.n * 2);
  s.subscribe(() => void s.double);
  class X extends JodsElement {
    render() {
      return html`${s.double}`;
    }
  }
  X.define("small-core-x");
  const el = document.body.appendChild(document.createElement("small-core-x"));
  s.n = 4;
  await new Promise((r) => setTimeout(r, 5));
  expect(el.textContent).toBe("8");
  batch(s, () => (s.n = 5));
  await new Promise((r) => setTimeout(r, 5));
  expect(el.textContent).toBe("10");
});
