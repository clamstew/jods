import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { json, store, flush } from "../..";
import { sync } from "../../sync";

// A server store with two sync(): what one client sends has to reach the other one. sync() does not look at the
// store while it takes something in, so it has to hear of objects that came that way.
class Socket extends EventTarget {
  readyState = 1;
  other!: Socket;
  send(data: string) {
    this.other.dispatchEvent(new MessageEvent("message", { data }));
  }
}
const pair = () => {
  const a = new Socket(), b = new Socket();
  a.other = b;
  b.other = a;
  return [a, b];
};
const sorted = (v: any): any =>
  Array.isArray(v) ? v.map(sorted) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v;
const text = (s: any) => JSON.stringify(sorted(json(s)));

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => void vi.restoreAllMocks());

it.each([{ throttleMs: 0 }, { throttleMs: 1 }, {}])("sends an edit inside of an object that came from the other side, with %j", (options) => {
  vi.useFakeTimers();
  const s: any = store({ a: 1 }), sent: any[] = [];
  const socket: any = { onmessage: null, readyState: 1, send: (d: string) => sent.push(JSON.parse(d).changes) };
  const stop = sync(socket, s, options);
  socket.onmessage({ data: JSON.stringify({ clientId: "x", changes: { e: { __added: { v: 1 } } } }) });
  flush();
  expect(s.e.v).toBe(1);
  s.e.v = 2;
  vi.advanceTimersByTime(500);
  flush();
  expect(JSON.stringify(sent)).toContain("2");
  stop();
  vi.useRealTimers();
});

const edits: ((c: any, i: number) => void)[] = [
  (c) => c.a++,
  (c, i) => (c.e = { v: [i] }),
  (c) => delete c.e,
  (c, i) => (c.f = { v: [i] }),
  (c) => delete c.f,
  (c) => c.o.x++,
  (c, i) => (c.o = { x: i }),
  (c, i) => c.e && (c.e.v[0] = i),
  (c, i) => c.rows.push({ n: i }),
  (c) => c.rows[0] && c.rows[0].n++,
  (c) => c.rows.shift(),
  (c) => (c.rows = []),
  (c, i) => (c.o.z = { v: i }),
  (c) => delete c.o.z,
];

it("a server passes everything on, in random programs", () => {
  for (let seed = 1; seed <= 150; seed++) {
    let x = (seed * 2654435761) >>> 0;
    const rnd = (n: number) => {
      x ^= x << 13;
      x >>>= 0;
      x ^= x >>> 17;
      x ^= x << 5;
      x >>>= 0;
      return x % n;
    };
    const [client, server, second] = [0, 0, 0].map(() => store({ a: 1, o: { x: 1 }, rows: [{ n: 1 }] }) as any);
    const [a, b] = pair(), [c, d] = pair(), options = { throttleMs: 0 };
    const stops = [sync(a as any, client, options), sync(b as any, server, options), sync(c as any, server, options), sync(d as any, second, options)];
    const done: number[] = [];
    for (let i = 0; i < 12; i++) {
      done.push(rnd(edits.length));
      edits[done[i]](client, i + 10);
      flush();
      expect([seed, done, text(server), text(second)]).toEqual([seed, done, text(client), text(client)]);
    }
    stops.forEach((stop) => stop());
  }
});
