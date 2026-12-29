import { describe, it, expect } from "vitest";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { createRequire } from "node:module";
import { flush, onUpdate } from "../../index";

const distDir = resolve(__dirname, "../../../dist");
const distIndexJs = resolve(distDir, "index.js");
const distIndexCjs = resolve(distDir, "index.cjs");
const distBatchJs = resolve(distDir, "batch.js");
const distBatchCjs = resolve(distDir, "batch.cjs");
const distStreamJs = resolve(distDir, "stream.js");
const distStreamCjs = resolve(distDir, "stream.cjs");

const distReady =
  existsSync(distIndexJs) &&
  existsSync(distIndexCjs) &&
  existsSync(distBatchJs) &&
  existsSync(distBatchCjs) &&
  existsSync(distStreamJs) &&
  existsSync(distStreamCjs);

function fakeSource() {
  const listeners = new Map<string, Set<(event: any) => void>>();
  return {
    addEventListener(name: string, handler: (event: any) => void) {
      if (!listeners.has(name)) listeners.set(name, new Set());
      listeners.get(name)!.add(handler);
    },
    removeEventListener(name: string, handler: (event: any) => void) {
      listeners.get(name)?.delete(handler);
    },
    emit(data: string) {
      for (const handler of listeners.get("message") ?? []) {
        handler({ data });
      }
    },
  };
}

async function waitForFlush() {
  await new Promise((resolve) => setTimeout(resolve, 40));
}

describe("mixed ESM/CJS jods/batch and jods/stream", () => {
  it.skipIf(!distReady)(
    "coalesces ESM jods store writes through CJS jods/batch",
    async () => {
      const { store } = await import(pathToFileURL(distIndexJs).href);
      const req = createRequire(pathToFileURL(distBatchCjs).href);
      const { batch } = req(distBatchCjs) as {
        batch: (s: any, fn: () => void) => void;
      };
      const s = store({ n: 0 });
      let calls = 0;
      onUpdate(s, () => {
        calls++;
      });
      calls = 0;
      batch(s, () => {
        s.n = 1;
        s.n = 2;
      });
      flush();
      expect(s.n).toBe(2);
      expect(calls).toBe(1);
    }
  );

  it.skipIf(!distReady)(
    "coalesces CJS jods store writes through ESM jods/batch",
    async () => {
      const req = createRequire(pathToFileURL(distIndexCjs).href);
      const { store } = req(distIndexCjs) as {
        store: (init: { n: number }) => any;
      };
      const { batch } = await import(pathToFileURL(distBatchJs).href);
      const s = store({ n: 0 });
      let calls = 0;
      onUpdate(s, () => {
        calls++;
      });
      calls = 0;
      batch(s, () => {
        s.n = 1;
        s.n = 2;
      });
      flush();
      expect(s.n).toBe(2);
      expect(calls).toBe(1);
    }
  );

  it.skipIf(!distReady)(
    "coalesces ESM jods store writes through CJS jods/stream { batch: true }",
    async () => {
      const { store } = await import(pathToFileURL(distIndexJs).href);
      const req = createRequire(pathToFileURL(distStreamCjs).href);
      const { stream } = req(distStreamCjs) as {
        stream: (source: any, s: any, opts: any) => () => void;
      };
      const s = store({ items: [] as string[] });
      let calls = 0;
      onUpdate(s, () => {
        calls++;
      });
      calls = 0;
      const source = fakeSource();
      const stop = stream(source, s, {
        into: "items",
        batch: true,
        transform: (event: any) => event.data,
      });
      source.emit("a");
      source.emit("b");
      await waitForFlush();
      expect(s.items).toEqual(["a", "b"]);
      expect(calls).toBe(1);
      stop();
    }
  );

  it.skipIf(!distReady)(
    "coalesces CJS jods store writes through ESM jods/stream { batch: true }",
    async () => {
      const req = createRequire(pathToFileURL(distIndexCjs).href);
      const { store } = req(distIndexCjs) as {
        store: (init: { items: string[] }) => any;
      };
      const { stream } = await import(pathToFileURL(distStreamJs).href);
      const s = store({ items: [] as string[] });
      let calls = 0;
      onUpdate(s, () => {
        calls++;
      });
      calls = 0;
      const source = fakeSource();
      const stop = stream(source, s, {
        into: "items",
        batch: true,
        transform: (event: any) => event.data,
      });
      source.emit("a");
      source.emit("b");
      await waitForFlush();
      expect(s.items).toEqual(["a", "b"]);
      expect(calls).toBe(1);
      stop();
    }
  );
});
