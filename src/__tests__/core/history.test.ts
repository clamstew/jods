import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { readFileSync, existsSync } from "fs";
import { resolve } from "path";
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

  it("built dist/history.js defaults active to true (not NODE_ENV)", () => {
    // The original bug only appeared after vite replaced NODE_ENV with
    // "production". Guard the published chunk, not just source.
    const built = resolve(__dirname, "../../../dist/history.js");
    if (!existsSync(built)) {
      // Local `vitest` without a prior `pnpm build` — skip rather than fail.
      return;
    }
    const src = readFileSync(built, "utf8");
    expect(src).toMatch(/active\s*=\s*options\.active\s*\?\?\s*true/);
    expect(src).not.toMatch(
      /active\s*=\s*options\.active\s*\?\?\s*[^\n]*NODE_ENV/
    );
  });
});
