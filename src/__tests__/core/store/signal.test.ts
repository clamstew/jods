import { describe, it, expect, vi, afterEach } from "vitest";
import {
  createSignal,
  getCurrentSubscriber,
  setCurrentSubscriber,
  beginSignalNotificationDeferral,
  endSignalNotificationDeferral,
  flushDeferredSignalNotifications,
  resetSignalNotificationDeferral,
  isSignalNotificationDeferred,
  beginStoreQueues,
  endStoreQueues,
} from "../../../core/store/signal";

const SIGNAL_DEFERRAL = Symbol.for("jods.sd"); // sd: signalDeferral

function signalDeferralState(): {
  a: object[];
  w?: object;
} {
  return (globalThis as any)[SIGNAL_DEFERRAL];
}

describe("Signal Management (signal.ts)", () => {
  describe("createSignal", () => {
    it("should return a pair of functions (read, write)", () => {
      const [read, write] = createSignal(0);
      expect(typeof read).toBe("function");
      expect(typeof write).toBe("function");
    });

    it("read function should return the current value", () => {
      const [read] = createSignal(10);
      expect(read()).toBe(10);
    });

    it("write function should update the value", () => {
      const [read, write] = createSignal(0);
      write(20);
      expect(read()).toBe(20);
    });

    it("write function should not update if value is the same (Object.is)", () => {
      const initialValue = { a: 1 };
      const [read, write] = createSignal(initialValue);
      const result = write(initialValue); // Write same object instance
      expect(read()).toBe(initialValue);
      expect(result).toBe(false); // Should indicate no change was made

      const numSignal = createSignal(0);
      const numResult1 = numSignal[1](0); // write 0 when it's already 0
      expect(numResult1).toBe(false);

      // Test NaN
      const nanSignal = createSignal(NaN);
      const nanResult = nanSignal[1](NaN);
      expect(nanResult).toBe(false);
      expect(isNaN(nanSignal[0]())).toBe(true);

      // Test +0 and -0 (Object.is considers them different)
      const zeroSignal = createSignal(+0);
      const zeroResult = zeroSignal[1](-0);
      expect(zeroResult).toBe(true); // Change should happen
      expect(Object.is(zeroSignal[0](), -0)).toBe(true);
    });

    it("read function should add current subscriber (a () => void callback) to its subscribers list", () => {
      const [read] = createSignal(0);
      const mockCb = vi.fn();
      setCurrentSubscriber(mockCb);
      read(); // Access to subscribe
      setCurrentSubscriber(null);
      expect((read as any).subscribers.has(mockCb)).toBe(true);
    });

    it("write function should call subscribed ( () => void ) callbacks if value changes", () => {
      const [read, write] = createSignal(0);
      const mockCb1 = vi.fn();
      const mockCb2 = vi.fn();

      setCurrentSubscriber(mockCb1);
      read(); // mockCb1 subscribes
      setCurrentSubscriber(mockCb2);
      read(); // mockCb2 subscribes
      setCurrentSubscriber(null);

      write(5);

      expect(mockCb1).toHaveBeenCalledTimes(1);
      expect(mockCb2).toHaveBeenCalledTimes(1);
    });

    it("restores signalDeferral.w when a subscriber throws", () => {
      const owner = {};
      const [read, write] = createSignal(0, owner);
      setCurrentSubscriber(() => {
        throw new Error("sub");
      });
      read();
      setCurrentSubscriber(null);

      const sd = signalDeferralState();
      const prevW = sd.w;
      expect(() => write(1)).toThrow("sub");
      expect(sd.w).toBe(prevW);
    });

    it("restores signalDeferral.w when a markDirty callback throws during deferral", () => {
      const owner = {};
      const [read, write] = createSignal(0, owner);
      const markDirty = () => {
        throw new Error("mark");
      };
      (markDirty as any).__m = 1; // __m: markDirty brand
      setCurrentSubscriber(markDirty);
      read();
      setCurrentSubscriber(null);

      beginStoreQueues(owner);
      const sd = signalDeferralState();
      const prevW = sd.w;
      try {
        expect(() => write(1)).toThrow("mark");
        expect(sd.w).toBe(prevW);
      } finally {
        endStoreQueues(owner);
        resetSignalNotificationDeferral();
      }
    });

    it("write function should not call ( () => void ) callbacks if value does not change", () => {
      const [read, write] = createSignal(0);
      const mockCb = vi.fn();

      setCurrentSubscriber(mockCb);
      read(); // mockCb subscribes
      setCurrentSubscriber(null);

      mockCb.mockClear();

      write(0); // Write same value

      expect(mockCb).not.toHaveBeenCalled();
    });
  });

  describe("signal notification deferral", () => {
    afterEach(() => {
      resetSignalNotificationDeferral();
    });

    it("should defer subscriber callbacks until flush", () => {
      const [read, write] = createSignal(0);
      const mockCb = vi.fn();
      setCurrentSubscriber(mockCb);
      read();
      setCurrentSubscriber(null);

      beginSignalNotificationDeferral();
      expect(isSignalNotificationDeferred()).toBe(true);
      write(1);
      write(2);
      write(3);
      expect(mockCb).not.toHaveBeenCalled();

      flushDeferredSignalNotifications();
      expect(mockCb).toHaveBeenCalledTimes(1);

      endSignalNotificationDeferral();
      expect(isSignalNotificationDeferred()).toBe(false);
    });

    it("should coalesce callbacks across multiple signals into one flush", () => {
      const [readA, writeA] = createSignal(0);
      const [readB, writeB] = createSignal(0);
      const mockCb = vi.fn();
      setCurrentSubscriber(mockCb);
      readA();
      readB();
      setCurrentSubscriber(null);

      beginSignalNotificationDeferral();
      writeA(1);
      writeB(2);
      flushDeferredSignalNotifications();
      endSignalNotificationDeferral();

      expect(mockCb).toHaveBeenCalledTimes(1);
    });

    it("flush runs later callbacks then rethrows the first subscriber error", () => {
      const [read, write] = createSignal(0);
      const later = vi.fn();
      setCurrentSubscriber(() => {
        throw new Error("sub");
      });
      read();
      setCurrentSubscriber(later);
      read();
      setCurrentSubscriber(null);

      beginSignalNotificationDeferral();
      write(1);
      expect(() => flushDeferredSignalNotifications()).toThrow("sub");
      endSignalNotificationDeferral();
      expect(later).toHaveBeenCalledTimes(1);
    });
  });

  describe("per-store batch queues", () => {
    afterEach(() => {
      resetSignalNotificationDeferral();
    });

    it("removes a store from signalDeferral.a when its queues end", () => {
      const owner = {};
      const sd = signalDeferralState();
      beginStoreQueues(owner);
      expect(sd.a).toContain(owner);
      endStoreQueues(owner);
      expect(sd.a).not.toContain(owner);
      endStoreQueues(owner);
      expect(sd.a).not.toContain(owner);
    });

    it("pops nested queue entries for the same store one at a time", () => {
      const owner = {};
      const other = {};
      const sd = signalDeferralState();
      beginStoreQueues(owner);
      beginStoreQueues(other);
      beginStoreQueues(owner);
      expect(sd.a.filter((sc) => sc === owner)).toHaveLength(2);
      endStoreQueues(owner);
      expect(sd.a).toContain(owner);
      expect(sd.a).toContain(other);
      endStoreQueues(owner);
      expect(sd.a).not.toContain(owner);
      expect(sd.a).toContain(other);
      endStoreQueues(other);
      expect(sd.a).toEqual([]);
    });
  });

  describe("getCurrentSubscriber and setCurrentSubscriber", () => {
    it("should get and set the current global subscriber (a () => void callback)", () => {
      expect(getCurrentSubscriber()).toBeNull();
      const mockCb = vi.fn(); // Represents a tracking callback or similar
      setCurrentSubscriber(mockCb);
      expect(getCurrentSubscriber()).toBe(mockCb);
      setCurrentSubscriber(null);
      expect(getCurrentSubscriber()).toBeNull();
    });

    it("setting to null should clear the current subscriber (a () => void callback)", () => {
      const mockCb = vi.fn();
      setCurrentSubscriber(mockCb);
      expect(getCurrentSubscriber()).not.toBeNull();
      setCurrentSubscriber(null);
      expect(getCurrentSubscriber()).toBeNull();
    });
  });
});
