import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { store, flush } from "../../index";
import { sync, syncWithBroadcastChannel } from "../../sync";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const socket = (extra: object = {}) => ({
  send: vi.fn(),
  onmessage: null as any,
  ...extra,
});

describe("wrong calls say so", () => {
  it("sync: swapped arguments, or a socket that is missing", () => {
    const s = store({ a: 0 });
    expect(() => sync(s as any, socket() as any)).toThrow("(socket, store)");
    expect(() => sync(undefined as any, s)).toThrow("(socket, store)");
  });

  it("sync: a socket that cannot be listened to", () => {
    expect(() => sync({ send: vi.fn() }, store({ a: 0 }))).toThrow("(socket, store)");
  });

  it("but a receive-only source needs no send()", () => {
    const s = store({ n: 0 });
    const source = new EventTarget();
    const stop = sync(source as any, s, { receiveOnly: true });
    const changes = { n: { __old: 0, __new: 5 } };
    const data = JSON.stringify({ clientId: "server", changes });
    source.dispatchEvent(Object.assign(new Event("message"), { data }));
    flush();
    expect(s.n).toBe(5);
    stop();
  });

  it("syncWithBroadcastChannel: swapped arguments", () => {
    const s = store({ a: 0 });
    expect(() => syncWithBroadcastChannel("room" as any, s as any)).toThrow(
      "(store, channelName)"
    );
  });
});

describe("throttleMs (#294)", () => {
  it.each([
    [{ throttleMs: 300 }, 300],
    [{ throttle: 300 }, 300],
    [{ throttleMs: 50, throttle: 300 }, 50],
    [{}, 100],
  ])("%o sends after %i ms", (options, wait) => {
    const s = store({ a: 0 });
    const end = socket();
    const stop = sync(end, s, options);
    s.a = 1;
    vi.advanceTimersByTime(wait - 1);
    flush();
    expect(end.send).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    flush();
    expect(end.send).toHaveBeenCalledTimes(1);
    stop();
  });

  it("0 sends at once", () => {
    const s = store({ a: 0 });
    const end = socket();
    const stop = sync(end, s, { throttleMs: 0 });
    s.a = 1;
    flush();
    expect(end.send).toHaveBeenCalledTimes(1);
    stop();
  });
});

it.each([
  [undefined, true],
  [1, true],
  ["open", true], // RTCDataChannel
  ["connecting", false],
  ["closed", false],
  [0, false],
  [2, false],
  [3, false],
])("readyState %s: sends %s", (readyState, sends) => {
  const s = store({ a: 0 });
  const end = socket({ readyState });
  const stop = sync(end, s, { throttleMs: 0, autoReconnect: false });
  s.a = 1;
  flush();
  expect(end.send).toHaveBeenCalledTimes(sends ? 1 : 0);
  stop();
});

it("a real WebSocket type-checks", () => {
  const use = (ws: WebSocket) => sync(ws, store({ a: 0 }));
  flush();
  expect(use).toBeTypeOf("function");
});
