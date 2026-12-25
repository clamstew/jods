import { describe, it, expect, vi } from "vitest";
import { store } from "../../../core/store";

describe("setState()", () => {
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
