/** @jsxImportSource react */
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { act } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { usePersist } from "../../../frameworks/react";
import { store } from "../../../core/store";
import * as React from "react";
import { flush } from "../../../index";

interface TestStore {
  count: number;
  name: string;
}

const createSyncStorage = (data: Record<string, string> = {}) => {
  const storage: {
    data: Record<string, string>;
    getItem: (key: string) => string | null;
    setItem: (key: string, value: string) => void;
    removeItem: (key: string) => void;
  } = {
    data: { ...data },
    getItem: vi.fn((key: string) => storage.data[key] ?? null),
    setItem: vi.fn((key: string, value: string) => {
      storage.data[key] = value;
    }),
    removeItem: vi.fn((key: string) => {
      delete storage.data[key];
    }),
  };
  return storage;
};

const createDeferredAsyncStorage = (data: Record<string, string> = {}) => {
  let resolveGet: (() => void) | null = null;
  const storage: {
    data: Record<string, string>;
    getItem: (key: string) => Promise<string | null>;
    setItem: (key: string, value: string) => Promise<void>;
    removeItem: (key: string) => Promise<void>;
    resolveGet: () => void;
  } = {
    data: { ...data },
    getItem: vi.fn(
      (key: string) =>
        new Promise<string | null>((resolve) => {
          resolveGet = () => resolve(storage.data[key] ?? null);
        })
    ),
    setItem: vi.fn(async (key: string, value: string) => {
      storage.data[key] = value;
    }),
    removeItem: vi.fn(async (key: string) => {
      delete storage.data[key];
    }),
    resolveGet: () => {
      resolveGet?.();
      resolveGet = null;
    },
  };
  return storage;
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("usePersist React SSR hydration", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  it("if (isLoading) with sync storage: SSR Loading..., 0 hydration errors, then persisted value", async () => {
    const mockStorage = createSyncStorage({
      "ssr-key": JSON.stringify({ count: 42, name: "Saved" }),
    });
    const testStore = store<TestStore>({ count: 0, name: "Initial" });

    function App() {
      const { isLoading } = usePersist(mockStorage, testStore, {
        key: "ssr-key",
      });
      if (isLoading) return <p>Loading...</p>;
      return <p>{`${testStore.name}:${testStore.count}`}</p>;
    }

    vi.stubGlobal("document", undefined);
    const html = renderToString(<App />);
    vi.unstubAllGlobals();

    flush();
    expect(html).toContain("Loading...");
    expect(html).not.toContain("Saved");

    const el = document.createElement("div");
    el.innerHTML = html;
    const errors: unknown[] = [];
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

    await act(async () => {
      hydrateRoot(el, <App />, {
        onRecoverableError: (e) => errors.push(e),
      });
    });

    expect(errors).toEqual([]);

    await act(async () => {
      await Promise.resolve();
    });

    expect(el.textContent).toBe("Saved:42");
    quiet.mockRestore();
  });

  it("if (isLoading) with async storage: SSR Loading..., 0 hydration errors, stays pending, then updates", async () => {
    const mockStorage = createDeferredAsyncStorage({
      "async-ssr-key": JSON.stringify({ count: 7, name: "AsyncSaved" }),
    });
    const testStore = store<TestStore>({ count: 0, name: "Initial" });

    function App() {
      const { isLoading } = usePersist(mockStorage, testStore, {
        key: "async-ssr-key",
      });
      if (isLoading) return <p>Loading...</p>;
      return <p>{`${testStore.name}:${testStore.count}`}</p>;
    }

    vi.stubGlobal("document", undefined);
    const html = renderToString(<App />);
    vi.unstubAllGlobals();

    flush();
    expect(html).toContain("Loading...");

    const el = document.createElement("div");
    el.innerHTML = html;
    const errors: unknown[] = [];
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

    await act(async () => {
      hydrateRoot(el, <App />, {
        onRecoverableError: (e) => errors.push(e),
      });
    });

    expect(errors).toEqual([]);
    expect(el.textContent).toBe("Loading...");

    await act(async () => {
      mockStorage.resolveGet();
      await Promise.resolve();
    });

    expect(el.textContent).toBe("AsyncSaved:7");
    quiet.mockRestore();
  });

  it("without if (isLoading), sync storage: SSR initial value, 0 hydration errors, then persisted value", async () => {
    const mockStorage = createSyncStorage({
      "no-guard-key": JSON.stringify({ count: 99, name: "Persisted" }),
    });
    const testStore = store<TestStore>({ count: 1, name: "Start" });

    function App() {
      usePersist(mockStorage, testStore, { key: "no-guard-key" });
      return <p>{`${testStore.name}:${testStore.count}`}</p>;
    }

    vi.stubGlobal("document", undefined);
    const html = renderToString(<App />);
    vi.unstubAllGlobals();

    flush();
    expect(html).toContain("Start:1");
    expect(html).not.toContain("Persisted");

    const el = document.createElement("div");
    el.innerHTML = html;
    const errors: unknown[] = [];
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

    await act(async () => {
      hydrateRoot(el, <App />, {
        onRecoverableError: (e) => errors.push(e),
      });
    });

    expect(errors).toEqual([]);

    await act(async () => {
      await Promise.resolve();
    });

    expect(el.textContent).toBe("Persisted:99");
    quiet.mockRestore();
  });
});
