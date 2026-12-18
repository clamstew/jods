import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { existsSync } from "fs";
import { resolve } from "path";
import { pathToFileURL } from "url";
import { store } from "../../core/store";
import { history, History } from "../../core/history";

describe("history", () => {
  const originalNodeEnv = process.env.NODE_ENV;

  beforeEach(() => {
    // Mock process.env.NODE_ENV to "development" for testing
    process.env.NODE_ENV = "development";
  });

  afterEach(() => {
    process.env.NODE_ENV = originalNodeEnv;
    vi.restoreAllMocks();
  });

  it("should create a history instance", () => {
    const testStore = store({ count: 0 });
    const historyTracker = history(testStore);

    expect(historyTracker).toBeInstanceOf(History);
    expect(historyTracker.getEntries().length).toBe(1); // Initial state entry
    expect(historyTracker.getCurrentIndex()).toBe(0);
  });

  it("records by default even when NODE_ENV is production", () => {
    process.env.NODE_ENV = "production";
    const testStore = store({ count: 0 });
    const historyTracker = history(testStore);

    testStore.count = 1;
    testStore.count = 2;

    expect(historyTracker.getEntries().length).toBe(3);
    historyTracker.back();
    expect(testStore.count).toBe(1);
  });

  it("stays inactive when active: false is passed", () => {
    const testStore = store({ count: 0 });
    const historyTracker = history(testStore, { active: false });

    testStore.count = 1;

    expect(historyTracker.getEntries().length).toBe(0);
    historyTracker.back();
    expect(testStore.count).toBe(1);
  });

  it("should track store changes", () => {
    const testStore = store({ count: 0 });
    const historyTracker = history(testStore);

    testStore.count = 1;
    testStore.count = 2;

    expect(historyTracker.getEntries().length).toBe(3); // Initial + 2 changes
    expect(historyTracker.getCurrentIndex()).toBe(2);
  });

  it("should allow time traveling to past states", () => {
    const testStore = store({ count: 0 });
    const historyTracker = history(testStore);

    testStore.count = 1;
    testStore.count = 2;

    // Travel to initial state
    historyTracker.travelTo(0);
    expect(testStore.count).toBe(0);

    // Travel forward
    historyTracker.forward();
    expect(testStore.count).toBe(1);
  });

  it("should allow going backward in history", () => {
    const testStore = store({ count: 0 });
    const historyTracker = history(testStore);

    testStore.count = 1;
    testStore.count = 2;

    historyTracker.back();
    expect(testStore.count).toBe(1);
    historyTracker.back();
    expect(testStore.count).toBe(0);
  });

  it("should respect maxEntries option", () => {
    const testStore = store({ count: 0 });
    const historyTracker = history(testStore, { maxEntries: 2 });

    testStore.count = 1;
    testStore.count = 2; // This should push out the initial state

    expect(historyTracker.getEntries().length).toBe(2);
    expect(historyTracker.getCurrentIndex()).toBe(1);
    expect(historyTracker.getEntries()[0].state.count).toBe(1);
    expect(historyTracker.getEntries()[1].state.count).toBe(2);
  });

  it("should clear history", () => {
    const testStore = store({ count: 0 });
    const historyTracker = history(testStore);

    testStore.count = 1;
    testStore.count = 2;

    historyTracker.clear();
    expect(historyTracker.getEntries().length).toBe(1);
    expect(historyTracker.getCurrentIndex()).toBe(0);
  });

  it("should create diff objects with state changes", () => {
    const testStore = store({ count: 0, name: "test" });
    const historyTracker = history(testStore);

    testStore.count = 1;

    const entries = historyTracker.getEntries();
    expect(entries[1].diff).toBeDefined();
    // The diff should show that count changed from 0 to 1
    expect(entries[1].diff?.count).toBeDefined();
  });

  it("built dist defaults active to true (runtime, not NODE_ENV / minify)", async () => {
    // Source-level NODE_ENV was replaced with "production" in published
    // builds, which silently disabled history. Assert the built chunks'
    // runtime behavior so esbuild minify (`!0`, mangled names) cannot break
    // a fragile text regex on dist/history.js.
    const distIndex = resolve(__dirname, "../../../dist/index.js");
    const distHistory = resolve(__dirname, "../../../dist/history.js");
    if (!existsSync(distIndex) || !existsSync(distHistory)) {
      // Local `vitest` without a prior `pnpm build` — skip rather than fail.
      return;
    }

    const { store: builtStore } = await import(
      pathToFileURL(distIndex).href
    );
    const { history: builtHistory } = await import(
      pathToFileURL(distHistory).href
    );

    const s = builtStore({ count: 0 });
    const h = builtHistory(s);
    expect(h.getEntries().length).toBe(1);
    s.count = 1;
    expect(h.getEntries().length).toBe(2);
    h.back();
    expect(s.count).toBe(0);
    expect(h.getCurrentIndex()).toBe(0);

    const sOff = builtStore({ count: 0 });
    const hOff = builtHistory(sOff, { active: false });
    sOff.count = 1;
    expect(hOff.getEntries().length).toBe(0);
  });
});
