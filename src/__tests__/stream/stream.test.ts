import { describe, it, expect, vi, afterEach } from "vitest";
import { store } from "../../core/store";
import { json } from "../../core";
import { isBatchActive } from "../../core/batch";
import {
  stream,
  fromLineStream,
  applyStreamPatch,
  isJsonPatchOperation,
} from "../../stream";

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
    emitRaw(event: any) {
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
    count(type: string) {
      return (listeners[type] || []).length;
    },
  };
}

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("stream", () => {
  describe("JSON Patch application", () => {
    it("appends to an array with the `-` token", () => {
      const s = store({ messages: [] as any[] });
      const src = createTestSource();
      stream(src, s, {
        mapToPatch: (msg) => ({
          op: "add",
          path: "/messages/-",
          value: msg.data,
        }),
      });

      src.emit("hello");
      src.emit("world");

      expect(json(s).messages).toEqual(["hello", "world"]);
    });

    it("replaces a nested path", () => {
      const s = store({ tabState: { active: false } as any });
      const src = createTestSource();
      stream(src, s, {
        mapToPatch: (event) => ({
          op: "replace",
          path: "/tabState",
          value: event.data,
        }),
      });

      src.emit({ active: true });
      expect(json(s).tabState).toEqual({ active: true });
    });

    it("removes an object key and an array index", () => {
      const s = store({ users: { a: 1, b: 2 } as any, list: [1, 2, 3] });
      const src = createTestSource();
      const stop = stream(src, s, { mapToPatch: (e) => e.data });

      src.emit({ op: "remove", path: "/users/a" });
      expect(json(s).users).toEqual({ b: 2 });

      src.emit({ op: "remove", path: "/list/1" });
      expect(json(s).list).toEqual([1, 3]);
      stop();
    });

    it("applies an array of operations", () => {
      const s = store({ messages: [] as any[], count: 0 });
      const src = createTestSource();
      stream(src, s, { mapToPatch: (e) => e.data });

      src.emit([
        { op: "add", path: "/messages/-", value: "x" },
        { op: "replace", path: "/count", value: 5 },
      ]);

      expect(json(s).messages).toEqual(["x"]);
      expect(s.count).toBe(5);
    });

    it("merges a partial object when the patch is not a JSON Patch op", () => {
      const s = store({ a: 1, b: 2 });
      const src = createTestSource();
      stream(src, s, { mapToPatch: (e) => e.data });

      src.emit({ b: 20, c: 30 } as any);
      expect(s.a).toBe(1);
      expect(s.b).toBe(20);
      expect((json(s) as any).c).toBe(30);
    });

    it("treats the raw event as a patch when no mapToPatch is set", () => {
      const s = store({ value: 0 });
      const src = createEmitter();
      stream(src as any, s, { eventName: "data" });

      src.emit("data", { op: "replace", path: "/value", value: 42 });
      expect(s.value).toBe(42);
    });
  });

  describe("pipeline", () => {
    it("drops events rejected by `filter`", () => {
      const s = store({ messages: [] as any[] });
      const src = createTestSource();
      stream(src, s, {
        filter: (e) => e.data?.type !== "heartbeat",
        mapToPatch: (e) => ({ op: "add", path: "/messages/-", value: e.data }),
      });

      src.emit({ type: "heartbeat" });
      src.emit({ type: "chat", text: "hi" });

      expect(json(s).messages).toEqual([{ type: "chat", text: "hi" }]);
    });

    it("reshapes events with `transform`", () => {
      const s = store({ users: {} as Record<string, any> });
      const src = createTestSource();
      stream(src, s, {
        transform: (e) => ({ id: e.data.userId, value: e.data.payload }),
        mapToPatch: (d) => ({
          op: "add",
          path: `/users/${d.id}`,
          value: d.value,
        }),
      });

      src.emit({ userId: "7", payload: "online" });
      expect(json(s).users).toEqual({ "7": "online" });
    });

    it("parses JSON string payloads when `parseJson` is true", () => {
      const s = store({ messages: [] as any[] });
      const src = createTestSource();
      stream(src, s, {
        parseJson: true,
        mapToPatch: (msg) => ({ op: "add", path: "/messages/-", value: msg }),
      });

      src.emit(JSON.stringify({ text: "parsed" }));
      expect(json(s).messages).toEqual([{ text: "parsed" }]);
    });

    it("calls onMessage for surviving events", () => {
      const s = store({ v: 0 });
      const src = createTestSource();
      const seen = vi.fn();
      stream(src, s, {
        onMessage: seen,
        mapToPatch: (e) => ({ op: "replace", path: "/v", value: e.data }),
      });

      src.emit(1);
      expect(seen).toHaveBeenCalledWith({ data: 1 });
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
        schema,
        onError,
        transform: (e) => e.data,
        mapToPatch: (d) => ({ op: "add", path: "/items/-", value: d }),
      });

      src.emit({ id: "ok" });
      src.emit({ nope: true });

      expect(json(s).items).toEqual([{ id: "ok" }]);
      expect(onError).toHaveBeenCalledTimes(1);
    });

    it("uses the coerced value from safeParse", () => {
      const s = store({ v: 0 });
      const src = createTestSource();
      const schema = {
        safeParse: () => ({ success: true, data: { coerced: true } }),
      };
      stream(src, s, {
        schema,
        transform: (e) => e.data,
        mapToPatch: (d) => ({ op: "replace", path: "/v", value: d }),
      });

      src.emit({ anything: 1 });
      expect(s.v).toEqual({ coerced: true });
    });

    it("supports a predicate-function schema", () => {
      const s = store({ items: [] as any[] });
      const src = createTestSource();
      stream(src, s, {
        schema: (e) => e.data > 0,
        mapToPatch: (e) => ({ op: "add", path: "/items/-", value: e.data }),
      });

      src.emit(5);
      src.emit(-1);
      expect(json(s).items).toEqual([5]);
    });
  });

  describe("resilience", () => {
    it("does not crash on JSON parse errors and reports them", () => {
      const s = store({ messages: [] as any[] });
      const src = createTestSource();
      const onError = vi.fn();
      stream(src, s, {
        parseJson: true,
        onError,
        mapToPatch: (msg) => ({ op: "add", path: "/messages/-", value: msg }),
      });

      src.emit("{not valid json");
      src.emit(JSON.stringify({ ok: 1 }));

      expect(onError).toHaveBeenCalledTimes(1);
      expect(json(s).messages).toEqual([{ ok: 1 }]);
    });

    it("keeps running when mapToPatch throws", () => {
      const s = store({ count: 0 });
      const src = createTestSource();
      const onError = vi.fn();
      let first = true;
      stream(src, s, {
        onError,
        mapToPatch: (e) => {
          if (first) {
            first = false;
            throw new Error("boom");
          }
          return { op: "replace", path: "/count", value: e.data };
        },
      });

      src.emit(1);
      src.emit(2);
      expect(onError).toHaveBeenCalledTimes(1);
      expect(s.count).toBe(2);
    });

    it("skips when mapToPatch returns null/undefined", () => {
      const s = store({ count: 0 });
      const src = createTestSource();
      stream(src, s, { mapToPatch: () => null });
      src.emit(1);
      expect(s.count).toBe(0);
    });
  });

  describe("backpressure", () => {
    it("throttles application: events queue and flush after the window", async () => {
      const s = store({ items: [] as any[] });
      const src = createTestSource();
      stream(src, s, {
        throttle: 50,
        mapToPatch: (e) => ({ op: "add", path: "/items/-", value: e.data }),
      });

      src.emit(1);
      src.emit(2);
      // Still queued — not yet applied.
      expect(json(s).items).toEqual([]);

      await tick(70);
      expect(json(s).items).toEqual([1, 2]);
    });

    it("applies a coalesced flush and still lands every patch when batch is true", async () => {
      const s = store({ items: [] as any[] });
      const src = createTestSource();
      stream(src, s, {
        throttle: 30,
        batch: true,
        mapToPatch: (e) => ({ op: "add", path: "/items/-", value: e.data }),
      });

      src.emit("a");
      src.emit("b");
      src.emit("c");

      // Still queued during the throttle window.
      expect(json(s).items).toEqual([]);

      await tick(50);
      expect(json(s).items).toEqual(["a", "b", "c"]);
    });

    it("runs the flush inside an active batch transaction when batch is true", async () => {
      const s = store({ a: 0, b: 0 });
      let sawActiveBatch = false;
      s.subscribe(() => {
        if (isBatchActive()) sawActiveBatch = true;
      });
      const src = createTestSource();
      stream(src, s, {
        throttle: 30,
        batch: true,
        mapToPatch: (e) => e.data,
      });

      src.emit({ op: "replace", path: "/a", value: 1 });
      src.emit({ op: "replace", path: "/b", value: 2 });

      await tick(50);
      expect(json(s)).toMatchObject({ a: 1, b: 2 });
      expect(sawActiveBatch).toBe(true);
    });

    it("does not wrap the flush in a batch when batch is false", async () => {
      const s = store({ a: 0 });
      let sawActiveBatch = false;
      s.subscribe(() => {
        if (isBatchActive()) sawActiveBatch = true;
      });
      const src = createTestSource();
      stream(src, s, {
        throttle: 30,
        batch: false,
        mapToPatch: (e) => e.data,
      });

      src.emit({ op: "replace", path: "/a", value: 1 });

      await tick(50);
      expect(json(s).a).toBe(1);
      expect(sawActiveBatch).toBe(false);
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
      stream(gen(), s, {
        mapToPatch: (v) => ({ op: "add", path: "/items/-", value: v }),
      });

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
      stream(rs, s, {
        mapToPatch: (v) => ({ op: "add", path: "/items/-", value: v }),
      });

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
        { mapToPatch: (v) => ({ op: "replace", path: "/v", value: v }) }
      );

      emitFn!(99);
      expect(s.v).toBe(99);

      stop();
      expect(teardown).toHaveBeenCalledTimes(1);
    });

    it("listens on a custom eventName for EventEmitter sources", () => {
      const s = store({ v: 0 });
      const ee = createEmitter();
      stream(ee as any, s, {
        eventName: "tick",
        mapToPatch: (v) => ({ op: "replace", path: "/v", value: v }),
      });

      ee.emit("tick", 7);
      expect(s.v).toBe(7);
    });

    it("reports an error for unsupported sources", () => {
      const s = store({ v: 0 });
      const onError = vi.fn();
      stream({ nope: true } as any, s, { onError });
      expect(onError).toHaveBeenCalledTimes(1);
    });
  });

  describe("teardown", () => {
    it("detaches listeners and stops processing", () => {
      const s = store({ items: [] as any[] });
      const src = createTestSource();
      const stop = stream(src, s, {
        mapToPatch: (e) => ({ op: "add", path: "/items/-", value: e.data }),
      });

      src.emit(1);
      expect(src.listenerCount("message")).toBe(1);

      stop();
      expect(src.listenerCount("message")).toBe(0);

      // Late events are ignored even if a stray reference fires.
      src.emit(2);
      expect(json(s).items).toEqual([1]);
    });

    it("is safe to call multiple times", () => {
      const s = store({ v: 0 });
      const src = createTestSource();
      const stop = stream(src, s, { mapToPatch: (e) => e.data });
      expect(() => {
        stop();
        stop();
      }).not.toThrow();
    });

    it("clears pending throttled work on teardown", async () => {
      const s = store({ items: [] as any[] });
      const src = createTestSource();
      const stop = stream(src, s, {
        throttle: 50,
        mapToPatch: (e) => ({ op: "add", path: "/items/-", value: e.data }),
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
      const stop = stream(src, s, { mapToPatch: (e) => e.data });

      expect(src.addEventListener).not.toHaveBeenCalled();
      src.emit({ op: "replace", path: "/v", value: 1 });
      expect(s.v).toBe(0);
      expect(typeof stop).toBe("function");
    });

    it("still runs async-iterable sources on the server", async () => {
      vi.stubGlobal("window", undefined);
      const s = store({ items: [] as any[] });
      async function* gen() {
        yield 1;
      }
      stream(gen(), s, {
        mapToPatch: (v) => ({ op: "add", path: "/items/-", value: v }),
      });
      await tick(10);
      expect(json(s).items).toEqual([1]);
    });
  });

  describe("helpers", () => {
    it("isJsonPatchOperation identifies ops", () => {
      expect(isJsonPatchOperation({ op: "add", path: "/x", value: 1 })).toBe(
        true
      );
      expect(isJsonPatchOperation({ x: 1 })).toBe(false);
    });

    it("applyStreamPatch can be used directly", () => {
      const s = store({ list: [] as any[] });
      applyStreamPatch(s, { op: "add", path: "/list/-", value: "z" });
      expect(json(s).list).toEqual(["z"]);
    });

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
