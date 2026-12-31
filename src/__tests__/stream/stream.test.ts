import { describe, it, expect, vi, afterEach } from "vitest";
import { store } from "../../core/store";
import { json } from "../../json";
import { isBatchActive } from "../../batch";
import { stream, fromLineStream } from "../../stream";
import { flush, onUpdate } from "../../index";

/**
 * A minimal WebSocket/EventSource-like source for tests: dispatches
 * `message` events through addEventListener and lets us simulate them.
 */
function createTestSource() {
  const listeners: Record<string, Array<(event: any) => void>> = {};
  return {
    readyState: 1,
    addEventListener: vi.fn((type: string, fn: (event: any) => void) => {
      (listeners[type] ||= []).push(fn);
    }),
    removeEventListener: vi.fn((type: string, fn: (event: any) => void) => {
      listeners[type] = (listeners[type] || []).filter((l) => l !== fn);
    }),
    emit(data: unknown) {
      const event = { data };
      (listeners["message"] || []).forEach((l) => l(event));
    },
    error(err: any) {
      (listeners["error"] || []).forEach((l) => l(err));
    },
    listenerCount(type = "message") {
      return (listeners[type] || []).length;
    },
  };
}

/** Tiny Node-style EventEmitter for tests. */
function createEmitter() {
  const listeners: Record<string, Array<(...a: any[]) => void>> = {};
  return {
    on(type: string, fn: (...a: any[]) => void) {
      (listeners[type] ||= []).push(fn);
    },
    off(type: string, fn: (...a: any[]) => void) {
      listeners[type] = (listeners[type] || []).filter((l) => l !== fn);
    },
    emit(type: string, ...args: any[]) {
      (listeners[type] || []).forEach((l) => l(...args));
    },
  };
}

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("stream", () => {
  describe("into / apply", () => {
    it("pushes into an array property via `into: \"messages\"`", () => {
      const s = store({ messages: [] as any[] });
      const src = createTestSource();
      stream(src, s, {
        into: "messages",
        transform: (e) => e.data,
      });

      src.emit("hello");
      src.emit("world");

      flush();
      expect(json(s).messages).toEqual(["hello", "world"]);
    });

    it("assigns into a non-array property", () => {
      const s = store({ tabState: { active: false } as any });
      const src = createTestSource();
      stream(src, s, {
        into: "tabState",
        transform: (e) => e.data,
      });

      src.emit({ active: true });
      flush();
      expect(json(s).tabState).toEqual({ active: true });
    });

    it("resolves dotted paths and key arrays", () => {
      const s = store({ chat: { messages: [] as any[] } });
      const src = createTestSource();
      stream(src, s, {
        into: "chat.messages",
        transform: (e) => e.data,
      });
      src.emit("via-dot");
      flush();
      expect(json(s).chat.messages).toEqual(["via-dot"]);

      const s2 = store({ chat: { messages: [] as any[] } });
      const src2 = createTestSource();
      stream(src2, s2, {
        into: ["chat", "messages"],
        transform: (e) => e.data,
      });
      src2.emit("via-array");
      flush();
      expect(json(s2).chat.messages).toEqual(["via-array"]);
    });

    it("accepts `into` as a mutate handler", () => {
      const s = store({ messages: [] as any[], lastAt: 0 });
      const src = createTestSource();
      stream(src, s, {
        into: (msg, store) => {
          store.messages!.push(msg);
          store.lastAt = 42;
        },
        transform: (e) => e.data,
      });

      src.emit("hi");
      flush();
      expect(json(s).messages).toEqual(["hi"]);
      expect(s.lastAt).toBe(42);
    });

    it("accepts an apply handler as the 3rd argument", () => {
      const s = store({ messages: [] as any[] });
      const src = createTestSource();
      stream(
        src,
        s,
        (msg, store) => {
          store.messages!.push(msg);
        },
        { transform: (e) => e.data }
      );

      src.emit("handler");
      flush();
      expect(json(s).messages).toEqual(["handler"]);
    });

    it("leaves out a key that would change what the store inherits", () => {
      const s = store<any>({ n: 0 }), src = createTestSource();
      stream(src, s, { transform: (e) => JSON.parse(e.data) });
      src.emit('{ "n": 1, "__proto__": { "extra": true } }');
      expect([s.n, s.extra, Object.getPrototypeOf(json(s)) === Object.prototype]).toEqual([1, undefined, true]);
    });

    it("shallow-merges the event into the store by default", () => {
      const s = store({ a: 1, b: 2 });
      const src = createTestSource();
      stream(src, s, { transform: (e) => e.data });

      src.emit({ b: 20, c: 30 });
      flush();
      expect(s.a).toBe(1);
      expect(s.b).toBe(20);
      expect((json(s) as any).c).toBe(30);
    });
  });

  describe("pipeline", () => {
    it("drops events rejected by `filter`", () => {
      const s = store({ messages: [] as any[] });
      const src = createTestSource();
      stream(src, s, {
        into: "messages",
        filter: (e) => e.data?.type !== "heartbeat",
        transform: (e) => e.data,
      });

      src.emit({ type: "heartbeat" });
      src.emit({ type: "chat", text: "hi" });

      flush();
      expect(json(s).messages).toEqual([{ type: "chat", text: "hi" }]);
    });

    it("reshapes events with `transform`", () => {
      const s = store({ users: {} as Record<string, any> });
      const src = createTestSource();
      stream(src, s, {
        transform: (e) => ({ id: e.data.userId, value: e.data.payload }),
        into: (d, store) => {
          store.users![d.id] = d.value;
        },
      });

      src.emit({ userId: "7", payload: "online" });
      flush();
      expect(json(s).users).toEqual({ "7": "online" });
    });

    it("parses JSON string payloads when `parseJson` is true", () => {
      const s = store({ messages: [] as any[] });
      const src = createTestSource();
      stream(src, s, {
        into: "messages",
        parseJson: true,
      });

      src.emit(JSON.stringify({ text: "parsed" }));
      flush();
      expect(json(s).messages).toEqual([{ text: "parsed" }]);
    });

    it("calls onMessage for surviving events", () => {
      const s = store({ v: 0 });
      const src = createTestSource();
      const seen = vi.fn();
      stream(src, s, {
        onMessage: seen,
        into: "v",
        transform: (e) => e.data,
      });

      src.emit(1);
      flush();
      expect(seen).toHaveBeenCalledWith(1);
      expect(s.v).toBe(1);
    });
  });

  describe("schema validation", () => {
    it("skips events that fail a safeParse schema", () => {
      const s = store({ items: [] as any[] });
      const src = createTestSource();
      const schema = {
        safeParse: (d: any) =>
          typeof d?.id === "string"
            ? { success: true, data: d }
            : { success: false, error: "bad" },
      };
      const onError = vi.fn();
      stream(src, s, {
        into: "items",
        schema,
        onError,
        transform: (e) => e.data,
      });

      src.emit({ id: "ok" });
      src.emit({ nope: true });

      flush();
      expect(json(s).items).toEqual([{ id: "ok" }]);
      expect(onError).toHaveBeenCalledTimes(1);
    });

    it("uses the coerced value from safeParse", () => {
      const s = store({ v: 0 as any });
      const src = createTestSource();
      const schema = {
        safeParse: () => ({ success: true, data: { coerced: true } }),
      };
      stream(src, s, {
        into: "v",
        schema,
        transform: (e) => e.data,
      });

      src.emit({ anything: 1 });
      flush();
      expect(s.v).toEqual({ coerced: true });
    });

    it("supports a predicate-function schema", () => {
      const s = store({ items: [] as any[] });
      const src = createTestSource();
      stream(src, s, {
        into: "items",
        // Schema runs after transform, so it sees the unwrapped value.
        transform: (e) => e.data,
        schema: (v) => v > 0,
      });

      src.emit(5);
      src.emit(-1);
      flush();
      expect(json(s).items).toEqual([5]);
    });
  });

  describe("resilience", () => {
    it("does not crash on JSON parse errors and reports them", () => {
      const s = store({ messages: [] as any[] });
      const src = createTestSource();
      const onError = vi.fn();
      stream(src, s, {
        into: "messages",
        parseJson: true,
        onError,
      });

      src.emit("{not valid json");
      src.emit(JSON.stringify({ ok: 1 }));

      flush();
      expect(onError).toHaveBeenCalledTimes(1);
      expect(json(s).messages).toEqual([{ ok: 1 }]);
    });

    it("keeps running when the apply handler throws", () => {
      const s = store({ count: 0 });
      const src = createTestSource();
      const onError = vi.fn();
      let first = true;
      stream(src, s, {
        onError,
        into: (v, store) => {
          if (first) {
            first = false;
            throw new Error("boom");
          }
          store.count = v;
        },
        transform: (e) => e.data,
      });

      src.emit(1);
      src.emit(2);
      flush();
      expect(onError).toHaveBeenCalledTimes(1);
      expect(s.count).toBe(2);
    });
  });

  describe("backpressure", () => {
    it.each(["throttleMs", "throttle"])("%s: events queue and flush after the window", async (name) => {
      const s = store({ items: [] as any[] });
      const src = createTestSource();
      stream(src, s, {
        into: "items",
        [name]: 50,
        transform: (e) => e.data,
      });

      src.emit(1);
      src.emit(2);
      flush();
      expect(json(s).items).toEqual([]);

      await tick(70);
      expect(json(s).items).toEqual([1, 2]);
    });

    it("runs a throttled flush inside jods/batch (one notify)", async () => {
      const s = store({ items: [] as any[] });
      const mockSubscriber = vi.fn();
      onUpdate(s, mockSubscriber);
      mockSubscriber.mockClear();
      const src = createTestSource();
      stream(src, s, {
        into: "items",
        throttleMs: 30,
        transform: (e) => e.data,
      });

      src.emit("a");
      src.emit("b");
      await tick(50);
      expect(json(s).items).toEqual(["a", "b"]);
      // Throttled flush is wrapped in jods/batch, one subscriber call
      expect(mockSubscriber).toHaveBeenCalledTimes(1);
    });

    it("runs a batch:true flush inside jods/batch (one notify)", async () => {
      const s = store({ a: 0, b: 0 });
      const mockSubscriber = vi.fn();
      onUpdate(s, mockSubscriber);
      mockSubscriber.mockClear();
      const src = createTestSource();
      stream(src, s, {
        batch: true,
        transform: (e) => e.data,
      });

      src.emit({ a: 1 });
      src.emit({ b: 2 });

      await tick(20);
      expect(json(s)).toMatchObject({ a: 1, b: 2 });
      // Both events flush in one jods/batch call, one subscriber call
      expect(mockSubscriber).toHaveBeenCalledTimes(1);
    });

    it("does not wrap immediate applies in a batch", () => {
      const s = store({ a: 0 });
      const mockSubscriber = vi.fn();
      onUpdate(s, mockSubscriber);
      mockSubscriber.mockClear();
      const src = createTestSource();
      stream(src, s, { transform: (e) => e.data });

      src.emit({ a: 1 });
      flush();
      expect(json(s).a).toBe(1);
      // Immediate apply notifies once without batching
      expect(mockSubscriber).toHaveBeenCalledTimes(1);
      expect(isBatchActive()).toBe(false);
    });
  });

  describe("source types", () => {
    it("consumes an AsyncIterable", async () => {
      const s = store({ items: [] as any[] });
      async function* gen() {
        yield 1;
        yield 2;
        yield 3;
      }
      stream(gen(), s, { into: "items" });

      await tick(10);
      expect(json(s).items).toEqual([1, 2, 3]);
    });

    it("consumes a ReadableStream", async () => {
      const s = store({ items: [] as any[] });
      const rs = new ReadableStream({
        start(controller) {
          controller.enqueue("x");
          controller.enqueue("y");
          controller.close();
        },
      });
      stream(rs, s, { into: "items" });

      await tick(10);
      expect(json(s).items).toEqual(["x", "y"]);
    });

    it("consumes a function source and calls its teardown", () => {
      const s = store({ v: 0 });
      const teardown = vi.fn();
      let emitFn: ((e: any) => void) | null = null;
      const stop = stream(
        ((emit: any) => {
          emitFn = emit;
          return teardown;
        }) as any,
        s,
        { into: "v" }
      );

      emitFn!(99);
      flush();
      expect(s.v).toBe(99);

      stop();
      flush();
      expect(teardown).toHaveBeenCalledTimes(1);
    });

    it("listens on a custom eventName for EventEmitter sources", () => {
      const s = store({ v: 0 });
      const ee = createEmitter();
      stream(ee as any, s, {
        eventName: "tick",
        into: "v",
      });

      ee.emit("tick", 7);
      flush();
      expect(s.v).toBe(7);
    });

    it("reports an error for unsupported sources", () => {
      const s = store({ v: 0 });
      const onError = vi.fn();
      stream({ nope: true } as any, s, { onError });
      flush();
      expect(onError).toHaveBeenCalledTimes(1);
    });
  });

  describe("teardown", () => {
    it("detaches listeners and stops processing", () => {
      const s = store({ items: [] as any[] });
      const src = createTestSource();
      const stop = stream(src, s, {
        into: "items",
        transform: (e) => e.data,
      });

      src.emit(1);
      flush();
      expect(src.listenerCount("message")).toBe(1);

      stop();
      flush();
      expect(src.listenerCount("message")).toBe(0);

      src.emit(2);
      flush();
      expect(json(s).items).toEqual([1]);
    });

    it("is safe to call multiple times", () => {
      const s = store({ v: 0 });
      const src = createTestSource();
      const stop = stream(src, s, { into: "v" });
      flush();
      expect(() => {
        stop();
        stop();
      }).not.toThrow();
    });

    it("clears pending throttled work on teardown", async () => {
      const s = store({ items: [] as any[] });
      const src = createTestSource();
      const stop = stream(src, s, {
        into: "items",
        throttleMs: 50,
        transform: (e) => e.data,
      });

      src.emit(1);
      stop();
      await tick(70);
      expect(json(s).items).toEqual([]);
    });
  });

  describe("SSR safety", () => {
    it("skips browser-only sources on the server", () => {
      vi.stubGlobal("window", undefined);
      const s = store({ v: 0 });
      const src = createTestSource();
      const stop = stream(src, s, {
        into: "v",
        transform: (e) => e.data,
      });

      flush();
      expect(src.addEventListener).not.toHaveBeenCalled();
      src.emit(1);
      flush();
      expect(s.v).toBe(0);
      expect(typeof stop).toBe("function");
    });

    it("still runs async-iterable sources on the server", async () => {
      vi.stubGlobal("window", undefined);
      const s = store({ items: [] as any[] });
      async function* gen() {
        yield 1;
      }
      stream(gen(), s, { into: "items" });
      await tick(10);
      expect(json(s).items).toEqual([1]);
    });
  });

  describe("helpers", () => {
    it("fromLineStream yields NDJSON values", async () => {
      const encoder = new TextEncoder();
      const rs = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(encoder.encode('{"a":1}\n{"b":'));
          controller.enqueue(encoder.encode("2}\n"));
          controller.close();
        },
      });

      const out: any[] = [];
      for await (const value of fromLineStream(rs)) out.push(value);
      expect(out).toEqual([{ a: 1 }, { b: 2 }]);
    });
  });
});
