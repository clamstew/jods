/**
 * Tests for computed property restoration during history time-travel.
 * 
 * This tests the fix for the issue where computed properties become undefined
 * after using history() to time-travel, because JSON serialization loses the
 * computed functions.
 */

import { describe, it, expect } from "vitest";
import { store, computed, flush } from "../index";
import { batch } from "../batch";
import { history } from "../history";
import { ComputedValue } from "../computed";

describe("Computed Properties + History Integration", () => {
  describe("basic computed restoration after time-travel", () => {
    interface AppState {
      count: number;
      doubled?: ComputedValue<number>;
    }

    it("should restore computed properties after goBack()", () => {
      const appState = store<AppState>({ count: 5 });
      appState.doubled = computed(() => appState.count * 2);

      const appHistory = history(appState);

      // Initial state: count=5, doubled=10
      flush();
      expect(appState.doubled).toBe(10);

      // Make some changes
      appState.count = 10; // doubled should be 20
      flush();
      expect(appState.doubled).toBe(20);
      appHistory.flush();

      appState.count = 15; // doubled should be 30
      flush();
      expect(appState.doubled).toBe(30);

      // Go back in history
      appHistory.undo();
      flush();
      expect(appState.count).toBe(10);
      // This was the bug: doubled would be undefined after time-travel
      expect(appState.doubled).toBe(20);

      // Go back again
      appHistory.undo();
      flush();
      expect(appState.count).toBe(5);
      expect(appState.doubled).toBe(10);

      // Go forward
      appHistory.redo();
      flush();
      expect(appState.count).toBe(10);
      expect(appState.doubled).toBe(20);

      appHistory.destroy();
    });

    it("should restore computed properties after travelTo()", () => {
      const appState = store<AppState>({ count: 1 });
      appState.doubled = computed(() => appState.count * 2);

      const appHistory = history(appState);

      // Make changes
      appState.count = 2;
      appHistory.flush();
      appState.count = 3;
      appHistory.flush();
      appState.count = 4;

      // Travel to index 1 (count=2)
      appHistory.travelTo(1);
      flush();
      expect(appState.count).toBe(2);
      expect(appState.doubled).toBe(4);

      // Travel to index 0 (count=1)
      appHistory.travelTo(0);
      flush();
      expect(appState.count).toBe(1);
      expect(appState.doubled).toBe(2);

      appHistory.destroy();
    });
  });

  describe("multiple computed properties", () => {
    interface TodoState {
      todos: Array<{ text: string; completed: boolean }>;
      total?: ComputedValue<number>;
      completed?: ComputedValue<number>;
      pending?: ComputedValue<number>;
    }

    it("should restore multiple computed properties after time-travel", () => {
      const todoState = store<TodoState>({
        todos: [],
      });

      todoState.total = computed(() => todoState.todos.length);
      todoState.completed = computed(
        () => todoState.todos.filter((t) => t.completed).length
      );
      todoState.pending = computed(
        () => todoState.todos.filter((t) => !t.completed).length
      );

      const todoHistory = history(todoState);

      // Initial: empty
      flush();
      expect(todoState.total).toBe(0);
      expect(todoState.completed).toBe(0);
      expect(todoState.pending).toBe(0);

      // Add a todo
      todoState.todos = [{ text: "Task 1", completed: false }];
      flush();
      expect(todoState.total).toBe(1);
      expect(todoState.pending).toBe(1);
      todoHistory.flush();

      // Complete it
      todoState.todos = [{ text: "Task 1", completed: true }];
      flush();
      expect(todoState.completed).toBe(1);
      expect(todoState.pending).toBe(0);

      // Go back - should restore computed properties
      todoHistory.undo();
      flush();
      expect(todoState.total).toBe(1);
      expect(todoState.completed).toBe(0);
      expect(todoState.pending).toBe(1);

      // Go back to empty
      todoHistory.undo();
      flush();
      expect(todoState.total).toBe(0);
      expect(todoState.completed).toBe(0);
      expect(todoState.pending).toBe(0);

      todoHistory.destroy();
    });
  });

  describe("nested computed properties", () => {
    interface StatsState {
      values: number[];
      sum?: ComputedValue<number>;
      average?: ComputedValue<number>;
    }

    it("should handle computed properties that depend on other computed", () => {
      const statsState = store<StatsState>({
        values: [1, 2, 3],
      });

      statsState.sum = computed(() =>
        statsState.values.reduce((a, b) => a + b, 0)
      );
      // average depends on sum (another computed)
      statsState.average = computed(() =>
        statsState.values.length > 0
          ? statsState.sum! / statsState.values.length
          : 0
      );

      const statsHistory = history(statsState);

      flush();
      expect(statsState.sum).toBe(6);
      expect(statsState.average).toBe(2);

      // Add a value
      statsState.values = [1, 2, 3, 4];
      flush();
      expect(statsState.sum).toBe(10);
      expect(statsState.average).toBe(2.5);

      // Go back
      statsHistory.undo();
      flush();
      expect(statsState.sum).toBe(6);
      expect(statsState.average).toBe(2);

      statsHistory.destroy();
    });
  });

  describe("computed with array methods", () => {
    interface TagState {
      items: Array<{ tags: string[] }>;
      allTags?: ComputedValue<string[]>;
    }

    it("should allow array methods on restored computed arrays", () => {
      const tagState = store<TagState>({
        items: [{ tags: ["a", "b"] }, { tags: ["c"] }],
      });

      tagState.allTags = computed(() =>
        tagState.items.flatMap((item) => item.tags)
      );

      const tagHistory = history(tagState);

      // Initial state
      flush();
      expect(tagState.allTags!.join(", ")).toBe("a, b, c");
      expect(tagState.allTags!.length).toBe(3);

      // Modify
      tagState.items = [{ tags: ["x", "y", "z"] }];
      flush();
      expect(tagState.allTags!.join(", ")).toBe("x, y, z");

      // Go back - array methods should still work
      tagHistory.undo();
      flush();
      expect(tagState.allTags!.join(", ")).toBe("a, b, c");
      expect(tagState.allTags!.length).toBe(3);
      expect(tagState.allTags!.map((t) => t.toUpperCase())).toEqual([
        "A",
        "B",
        "C",
      ]);

      tagHistory.destroy();
    });
  });

  describe("nested object computed properties (like store.stats.total)", () => {
    interface TodoStats {
      total?: ComputedValue<number>;
      completed?: ComputedValue<number>;
      pending?: ComputedValue<number>;
    }

    interface AppState {
      todos: Array<{ text: string; completed: boolean }>;
      stats: TodoStats;
    }

    it("should restore computed properties on nested objects after time-travel", () => {
      const appState = store<AppState>({
        todos: [],
        stats: {},
      });

      // Set up nested computed properties (like in the todo-app)
      appState.stats.total = computed(() => appState.todos.length);
      appState.stats.completed = computed(
        () => appState.todos.filter((t) => t.completed).length
      );
      appState.stats.pending = computed(
        () => appState.todos.filter((t) => !t.completed).length
      );

      const appHistory = history(appState);

      // Initial state
      flush();
      expect(appState.stats.total).toBe(0);
      expect(appState.stats.completed).toBe(0);
      expect(appState.stats.pending).toBe(0);

      // Add todos
      appState.todos = [
        { text: "Task 1", completed: false },
        { text: "Task 2", completed: true },
      ];
      flush();
      expect(appState.stats.total).toBe(2);
      expect(appState.stats.completed).toBe(1);
      expect(appState.stats.pending).toBe(1);
      appHistory.flush();

      // Add more
      appState.todos = [
        { text: "Task 1", completed: false },
        { text: "Task 2", completed: true },
        { text: "Task 3", completed: true },
      ];
      flush();
      expect(appState.stats.total).toBe(3);
      expect(appState.stats.completed).toBe(2);
      expect(appState.stats.pending).toBe(1);

      // Time-travel back - THIS was the bug!
      appHistory.undo();
      flush();
      expect(appState.stats.total).toBe(2);
      expect(appState.stats.completed).toBe(1);
      expect(appState.stats.pending).toBe(1);

      // Time-travel to beginning
      appHistory.travelTo(0);
      flush();
      expect(appState.stats.total).toBe(0);
      expect(appState.stats.completed).toBe(0);
      expect(appState.stats.pending).toBe(0);

      // Time-travel forward to latest
      appHistory.travelTo(2);
      flush();
      expect(appState.stats.total).toBe(3);
      expect(appState.stats.completed).toBe(2);
      expect(appState.stats.pending).toBe(1);

      appHistory.destroy();
    });

    it("should handle deeply nested computed properties", () => {
      interface DeepState {
        level1: {
          level2: {
            computed?: ComputedValue<number>;
          };
        };
        count: number;
      }

      const deepState = store<DeepState>({
        level1: { level2: {} },
        count: 5,
      });

      deepState.level1.level2.computed = computed(() => deepState.count * 10);

      const deepHistory = history(deepState);

      flush();
      expect(deepState.level1.level2.computed).toBe(50);

      deepState.count = 10;
      flush();
      expect(deepState.level1.level2.computed).toBe(100);

      // Time-travel back
      deepHistory.undo();
      flush();
      expect(deepState.level1.level2.computed).toBe(50);

      deepHistory.destroy();
    });
  });

  it.each([false, true])("brings back the one that was there when only it was replaced, in a batch: %s", (inBatch) => {
    const s: any = store({ count: 1 });
    const h = history(s);
    const set = () => void (s.total = computed(() => s.count * 3));
    if (inBatch) batch(s, set);
    else set();
    s.count = 2;
    h.flush();
    s.total = computed(() => s.count * 5);
    h.flush();
    s.count = 3;
    flush();
    expect(s.total).toBe(15);
    h.travelTo(1);
    flush();
    expect(s.total).toBe(6);
    h.travelTo(2);
    flush();
    expect(s.total).toBe(10);
  });
});
