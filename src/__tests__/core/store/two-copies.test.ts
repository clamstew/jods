import { beforeAll, describe, expect, it, vi } from "vitest";
import { flush, onUpdate } from "../../../index";

// One page can hold two copies of the same jods, for example one by `import` and one by `require`,
// or one file from a CDN for each part. The store is from copy A here, and what works with it from B.
type Main = typeof import("../../../index");
let A: Main, B: Main;
const load = async <T>(path: string): Promise<T> => (await import(/* @vite-ignore */ path)) as T;
const parts: any = {};

beforeAll(async () => {
  vi.resetModules();
  A = await load("../../../index");
  parts.elementA = await load("../../../element");
  vi.resetModules();
  B = await load("../../../index");
  parts.history = await load("../../../history");
  parts.batch = await load("../../../batch");
  parts.live = await load("../../../live");
});
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const make = () => A.store({ a: 1, l: [{ b: 1 }] });

describe("a store of one copy of jods and a helper of another one", () => {
  it("are two copies", () => expect(A.store).not.toBe(B.store));

  it("json() has the values of now", () => {
    const s = make();
    B.json(s);
    s.l[0].b = 2;
    expect(B.json(s)).toEqual({ a: 1, l: [{ b: 2 }] });
    expect(A.json(s)).toEqual({ a: 1, l: [{ b: 2 }] });
    s.a = 3;
    expect(B.json(s)).toEqual({ a: 3, l: [{ b: 2 }] });
  });

  it("jods/history has each step", () => {
    const s = make();
    const h = parts.history.history(s);
    s.l[0].b = 2;
    h.flush();
    s.l[0].b = 3;
    h.flush();
    s.l.push({ b: 4 });
    flush();
    expect(h.currentIndex).toBe(3);
    h.undo();
    h.undo();
    flush();
    expect(A.json(s)).toEqual({ a: 1, l: [{ b: 2 }] });
  });

  it("persist() of jods/live saves", async () => {
    const s = make(), stop = parts.live.persist(s, "two");
    s.l[0].b = 2;
    await wait(0);
    s.l[0].b = 3;
    s.l.push({ b: 9 });
    await wait(0);
    stop();
    const again = make();
    parts.live.persist(again, "two")();
    expect(A.json(again)).toEqual({ a: 1, l: [{ b: 3 }, { b: 9 }] });
    localStorage.clear();
  });

  it("sync() of jods/live sends, also between two copies of it", async () => {
    vi.resetModules();
    const other = await load<typeof import("../../../live")>("../../../live");
    const s = make(), t = make(), [p, q] = [new BroadcastChannel("two"), new BroadcastChannel("two")];
    const stops = [parts.live.sync(s, p), other.sync(t, q)];
    s.l[0].b = 2;
    await wait(20);
    t.l[0].b = 3;
    s.a = 5;
    await wait(20);
    for (const x of [s, t]) expect(A.json(x)).toEqual({ a: 5, l: [{ b: 3 }] });
    stops.forEach((stop) => stop());
    p.close();
    q.close();
  });

  it("batch(), computed(), subscribers and elements work across", async () => {
    const s = make(), other = B.store({ n: 0 });
    const double = B.computed(() => s.a * 2);
    const seen: unknown[] = [];
    onUpdate(other, () => void seen.push([other.n, s.a, double()]));
    parts.batch.batch(s, () => {
      s.a = 2;
      s.a = 3;
    });
    other.n = 1;
    flush();
    expect(seen).toEqual([[0, 1, 2], [0, 3, 6], [1, 3, 6]]);
    class E extends parts.elementA.JodsElement {
      render(this: any) {
        this.textContent = `${other.n} ${double()}`;
      }
    }
    (E as any).define("two-copies");
    const e = document.body.appendChild(document.createElement("two-copies"));
    other.n = 7;
    s.a = 4;
    await wait(0);
    expect(e.textContent).toBe("7 8");
    e.remove();
  });
});

it("a template of one copy in an element of the other one", async () => {
  vi.resetModules();
  const { html } = await load<typeof import("../../../html")>("../../../html");
  const s = make();
  class E extends parts.elementA.JodsElement {
    render() {
      return html`<ul>${s.l.map((x) => html`<li>${x.b}</li>`)}</ul>`;
    }
  }
  (E as any).define("two-copies-html");
  const e = document.body.appendChild(document.createElement("two-copies-html"));
  s.l.push({ b: 5 });
  s.l[0].b = 2;
  await wait(0);
  expect(e.textContent).toBe("25");
  e.remove();
});
