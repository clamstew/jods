import { describe, it, expect, vi } from "vitest";
import {
  initializeStateAndSignals,
  getState_impl,
  getStateWithComputedUnwrapped_impl,
} from "../../../core/store/state";
import { createSignal } from "../../../core/store/signal";
import { computed, ComputedValue } from "../../../core/computed";
import type { StoreState, Store } from "../../../core/store/types";
import type { Signal } from "../../../types";
import { isComputed } from "../../../core/computed";
import { store } from "../../../core/store";

describe("State Management (state.ts)", () => {
  describe("initializeStateAndSignals", () => {
    it("should initialize signals for all properties in initialState", () => {
      const initialState = { count: 0, name: "test" };
      const signals = new Map<string, Signal<any>>();
      const ck = new Set<string>();

      initializeStateAndSignals(initialState, signals, ck);

      expect(signals.has("count")).toBe(true);
      expect(signals.has("name")).toBe(true);
      expect(signals.get("count")![0]()).toBe(0);
      expect(signals.get("name")![0]()).toBe("test");
      expect(ck.size).toBe(0);
    });

    it("should identify and initialize computed properties", () => {
      const signals = new Map<string, Signal<any>>();
      const ck = new Set<string>();

      interface TestState {
        a: number;
        b: ComputedValue<number>;
      }

      const initialState: TestState = {
        a: 1,
        b: computed<number>(() => initialState.a + 1),
      };
      initializeStateAndSignals(initialState, signals, ck);

      expect(ck.has("b")).toBe(true);
      expect(signals.has("b")).toBe(true);

      const computedSignalContent = signals.get("b")![0]();
      expect(typeof computedSignalContent).toBe("function");
      expect(isComputed(computedSignalContent)).toBe(true);

      const compFunction = signals.get("b")![0]() as ComputedValue<number>;
      expect(compFunction()).toBe(2);
    });

    // TODO: Add test for activeTestHooks.onComputedPropertyAdded when it's implemented/mockable
  });

  describe("getState_impl", () => {
    it("should return the current state from signals", () => {
      const signals = new Map<string, Signal<any>>();
      signals.set("count", createSignal(10));
      signals.set("name", createSignal("example"));
      const ck = new Set<string>();
      const mockStoreProxy = {} as Store<StoreState>;

      const state = getState_impl(signals, ck, mockStoreProxy);
      expect(state).toEqual({ count: 10, name: "example" });
    });

    it("should return evaluated computed values if they are accessed via proxy", () => {
      const signals = new Map<string, Signal<any>>();
      signals.set("a", createSignal(5));
      const ck = new Set<string>(["b"]);

      const mockStoreInstance = {
        a: 5,
        get b() {
          return this.a * 2;
        },
        getState: () => ({ a: mockStoreInstance.a, b: mockStoreInstance.b }),
        setState: vi.fn(),
        subscribe: vi.fn(),
        toJSON: vi.fn(),
        batch: vi.fn(),
        beginBatch: vi.fn(),
        commitBatch: vi.fn(),
      } as { a: number; b: number } & Store<{ a: number; b: number }>;

      const state = getState_impl(
        signals,
        ck,
        mockStoreInstance
      );
      expect(state.a).toBe(5);
      expect(state.b).toBe(10);
      expect(state).toEqual({ a: 5, b: 10 });
    });
  });

  describe("getStateWithComputedUnwrapped_impl", () => {
    it("should return state with computed values unwrapped from signals", () => {
      const signals = new Map<string, Signal<any>>();
      signals.set("a", createSignal(3));
      signals.set(
        "b",
        createSignal(computed(() => signals.get("a")![0]() * 3))
      ); // b depends on a
      const ck = new Set<string>(); // b is in signals here

      const mockStoreProxy = {} as Store<StoreState>; // Simpler mock

      const state = getStateWithComputedUnwrapped_impl(
        signals,
        ck,
        mockStoreProxy
      );
      expect(state).toEqual({ a: 3, b: 9 });
    });

    it("should return state with computed values from proxy getters unwrapped", () => {
      const signals = new Map<string, Signal<any>>();
      signals.set("a", createSignal(4));
      const ck = new Set<string>(["b"]);

      const mockStoreInstance = {
        a: 4,
        get b() {
          return this.a * 2;
        },
        getState: () => ({ a: mockStoreInstance.a, b: mockStoreInstance.b }),
        setState: vi.fn(),
        subscribe: vi.fn(),
        toJSON: vi.fn(),
        batch: vi.fn(),
        beginBatch: vi.fn(),
        commitBatch: vi.fn(),
      } as { a: number; b: number } & Store<{ a: number; b: number }>;

      const state = getStateWithComputedUnwrapped_impl(
        signals,
        ck,
        mockStoreInstance
      );
      expect(state).toEqual({ a: 4, b: 8 });
    });
  });

  describe("store.setState (public API)", () => {
    it("updates existing properties and returns changedKeys / states", () => {
      const s = store({ count: 0, name: "initial" });
      const result = s.setState({ count: 1 });

      expect(result).not.toBeNull();
      expect(result!.changedKeys).toEqual(new Set(["count"]));
      expect(result!.prevState).toEqual({ count: 0, name: "initial" });
      expect(result!.currentState).toEqual({ count: 1, name: "initial" });
      expect(s.getState()).toEqual({ count: 1, name: "initial" });
    });

    it("adds new properties when they do not exist", () => {
      const s = store({ count: 0, name: "initial" });
      const result = s.setState({ newProp: "test" } as any);

      expect(result).not.toBeNull();
      expect(result!.changedKeys).toEqual(new Set(["newProp"]));
      expect(result!.currentState).toEqual({
        count: 0,
        name: "initial",
        newProp: "test",
      });
      expect(s.getState()).toMatchObject({ newProp: "test" });
    });

    it("returns null if no values were changed", () => {
      const s = store({ count: 0, name: "initial" });
      expect(s.setState({ count: 0 })).toBeNull();
      expect(s.getState().count).toBe(0);
    });

    it("notifies global subscribers when state changes", () => {
      const s = store({ count: 0, name: "initial" });
      const mockSubscriber = vi.fn();
      s.subscribe(mockSubscriber);
      mockSubscriber.mockClear();

      s.setState({ count: 5 });
      expect(mockSubscriber).toHaveBeenCalled();
      expect(mockSubscriber.mock.calls[0][0]).toMatchObject({
        count: 5,
        name: "initial",
      });
      expect(mockSubscriber.mock.calls[0][1]).toMatchObject({
        count: 0,
        name: "initial",
      });
    });

    it("does not notify after unsubscribe", () => {
      const s = store({ count: 0 });
      const mockSubscriber = vi.fn();
      const unsub = s.subscribe(mockSubscriber);
      mockSubscriber.mockClear();
      unsub();

      s.setState({ count: 10 });
      expect(mockSubscriber).not.toHaveBeenCalled();
    });
  });
});
