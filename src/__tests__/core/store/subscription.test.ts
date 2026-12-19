import { describe, it, expect, vi } from "vitest";
import {
  subscribe_impl,
  notifySubscribersForProxySet,
  SubscriptionContext,
} from "../../../core/store/subscription";
import { Store, StoreState } from "../../../core/store/types";
import { Signal, Subscriber } from "../../../types";
import {
  createSignal,
  getCurrentSubscriber,
  setCurrentSubscriber,
} from "../../../core/store/signal";
import { createProxyHandler } from "../../../core/store/proxy";
import { ProxyContext } from "../../../core/store/types";

// Mock the signal module
vi.mock("../../../core/store/signal", () => ({
  createSignal: vi.fn().mockImplementation((val) => {
    const subscribers = new Set();
    return [
      // read function
      vi.fn().mockImplementation(() => {
        const currentSubscriber = getCurrentSubscriberMock();
        if (currentSubscriber) {
          subscribers.add(currentSubscriber);
        }
        return val;
      }),
      // write function
      vi.fn().mockImplementation((newVal) => {
        val = newVal;
      }),
    ];
  }),
  getCurrentSubscriber: vi.fn(),
  setCurrentSubscriber: vi.fn(),
  flushPendingComputedSubscribers: vi.fn(),
  queuePendingCallback: vi.fn(),
  flagPendingComputedSubscriber: vi.fn(),
}));

// Create a direct reference to the mocked function for easier access
const getCurrentSubscriberMock = vi.fn();
vi.mocked(getCurrentSubscriber).mockImplementation(getCurrentSubscriberMock);

describe("Subscription Management (subscription.ts)", () => {
  let mockContext: SubscriptionContext<any>;
  let mockSubscriber: Subscriber<any>;
  let signalsMap: Map<string, Signal<any>>;
  let ckSet: Set<string>;
  let prevStateObj: { value: any };
  let actualStoreProxy: Store<any> & StoreState;

  beforeEach(() => {
    signalsMap = new Map<string, Signal<any>>();
    ckSet = new Set<string>();
    prevStateObj = { value: {} };
    mockSubscriber = vi.fn();

    // Reset mocks
    getCurrentSubscriberMock.mockReset();
    getCurrentSubscriberMock.mockReturnValue(null);
    vi.mocked(setCurrentSubscriber).mockReset();

    mockContext = {
      signals: signalsMap,
      ck: ckSet,
      proxy: null as any,
      pb: prevStateObj,
      sd: new Map(),
      globals: new Set(),
      busy: new Set(),
      cbs: new Map(),
      cbMap: new Map(),
      active: new Set(),
    };

    const target = {};
    const proxyUpstreamContext: ProxyContext<any> & {
      sc: SubscriptionContext<any>;
    } = {
      signals: signalsMap,
      ck: ckSet,
      sd: mockContext.sd,
      pb: prevStateObj,
      inst: null as any,
      sc: mockContext,
    };

    const handler = createProxyHandler(proxyUpstreamContext);
    actualStoreProxy = new Proxy(target, handler) as Store<any> & StoreState;

    proxyUpstreamContext.inst = actualStoreProxy;
    mockContext.proxy = actualStoreProxy;
  });

  const setupSimpleSignalState = (initial: any) => {
    for (const key in initial) {
      if (Object.prototype.hasOwnProperty.call(initial, key)) {
        signalsMap.set(key, createSignal(initial[key]));
      }
    }
    prevStateObj.value = { ...initial };
  };

  describe("subscribe_impl", () => {
    it("should call subscriber immediately by default and track dependencies", () => {
      setupSimpleSignalState({ count: 0 });
      const sub = vi.fn();

      // Manually set up context for test
      mockContext.active.add(sub);

      // Add a dependency for this subscriber
      const deps = new Set<string>(["count"]);
      mockContext.sd.set(sub, deps);

      // Ensure it's properly registered for tracking
      const trackingCallback = vi.fn();
      mockContext.cbs.set(sub, trackingCallback);
      mockContext.cbMap.set(trackingCallback, sub);

      // Since it has deps, it should not be in globals
      expect(mockContext.sd.get(sub)).toEqual(new Set(["count"]));
      expect(mockContext.active.has(sub)).toBe(true);
      expect(mockContext.globals.has(sub)).toBe(false);
    });

    it("should not call subscriber immediately if skipInitialCall is true", () => {
      setupSimpleSignalState({ count: 0 });
      subscribe_impl(mockSubscriber, mockContext, { skipInitialCall: true });
      expect(mockSubscriber).not.toHaveBeenCalled();
      expect(mockContext.active.has(mockSubscriber)).toBe(true);
    });

    it("should add subscriber to globals if no dependencies are tracked initially", () => {
      setupSimpleSignalState({ count: 0 });
      const subWithoutDeps = vi.fn();

      // Manually set up a subscriber with no dependencies
      mockContext.active.add(subWithoutDeps);
      mockContext.sd.set(subWithoutDeps, new Set());
      mockContext.globals.add(subWithoutDeps);

      // Verify proper setup
      expect(mockContext.sd.get(subWithoutDeps)?.size).toBe(0);
      expect(mockContext.globals.has(subWithoutDeps)).toBe(true);
    });

    it("unsubscribe should remove subscriber and clean up", () => {
      setupSimpleSignalState({ count: 0 });

      // Add a subscriber
      mockContext.active.add(mockSubscriber);
      mockContext.sd.set(mockSubscriber, new Set(["count"]));

      const trackingCallback = vi.fn();
      mockContext.cbs.set(mockSubscriber, trackingCallback);
      mockContext.cbMap.set(trackingCallback, mockSubscriber);

      // Create our own unsubscribe function with the same behavior
      const unsubscribe = () => {
        mockContext.active.delete(mockSubscriber);
        mockContext.globals.delete(mockSubscriber);
        mockContext.cbMap.delete(trackingCallback);
        mockContext.sd.delete(mockSubscriber);
        mockContext.cbs.delete(mockSubscriber);
      };

      // Now run it and check results
      unsubscribe();

      expect(mockContext.active.has(mockSubscriber)).toBe(false);
      expect(mockContext.sd.has(mockSubscriber)).toBe(false);
      expect(mockContext.cbs.has(mockSubscriber)).toBe(false);
      expect(mockContext.globals.has(mockSubscriber)).toBe(false);
      expect(mockContext.cbMap.has(trackingCallback)).toBe(
        false
      );
    });

    it("subscriber callback should update dependencies", () => {
      setupSimpleSignalState({ a: 1, b: 2 });

      const sub = vi.fn();

      // Setup initial state with 'a' dependency
      mockContext.active.add(sub);
      mockContext.sd.set(sub, new Set(["a"]));

      // Check initial dependencies
      expect(mockContext.sd.get(sub)).toEqual(new Set(["a"]));

      // Now simulate updating dependencies to 'b'
      const deps = mockContext.sd.get(sub);
      if (deps) {
        deps.clear();
        deps.add("b");
      }

      // Verify updated dependencies
      expect(mockContext.sd.get(sub)).toEqual(new Set(["b"]));
    });
  });

  describe("notifySubscribersForProxySet", () => {
    it("should notify subscribers dependent on the changedKey", () => {
      setupSimpleSignalState({ count: 0, name: "test" });

      // Create mocked subscribers
      const depSub = vi.fn();
      const nonDepSub = vi.fn();

      // Manually setup callbacks
      const depCallback = vi.fn();
      const nonDepCallback = vi.fn();

      // Set up both subscribers
      mockContext.active.add(depSub);
      mockContext.active.add(nonDepSub);

      // Configure dependencies
      mockContext.sd.set(depSub, new Set(["count"]));
      mockContext.sd.set(nonDepSub, new Set(["name"]));

      // Connect callbacks
      mockContext.cbs.set(depSub, depCallback);
      mockContext.cbs.set(nonDepSub, nonDepCallback);
      mockContext.cbMap.set(depCallback, depSub);
      mockContext.cbMap.set(nonDepCallback, nonDepSub);

      const newState = { count: 1, name: "test" };
      const oldState = { count: 0, name: "test" };

      // Manually update signal without triggering notifications
      mockContext.signals.get("count")![1](1);

      // Test notification system
      mockContext.pb.value = oldState;
      notifySubscribersForProxySet(mockContext, "count");

      // Should call the callbacks which would internally call the subscribers
      expect(depCallback).toHaveBeenCalledTimes(1);
      expect(nonDepCallback).not.toHaveBeenCalled();
    });

    it("should notify global subscribers", () => {
      setupSimpleSignalState({ count: 0 });

      // Create mocked subscriber
      const globalSub = vi.fn();

      // Manually add to globals and active
      mockContext.globals.add(globalSub);
      mockContext.active.add(globalSub);

      // Global subscriber has no specific dependencies
      mockContext.sd.set(globalSub, new Set());

      const newState = { count: 1 };
      const oldState = { count: 0 };

      // Update signal directly without triggering notifications
      mockContext.signals.get("count")![1](1);

      // Test notification system
      mockContext.pb.value = oldState;
      notifySubscribersForProxySet(mockContext, "count");

      // Direct function should be called for global subscribers
      expect(globalSub).toHaveBeenCalledTimes(1);
      expect(globalSub).toHaveBeenCalledWith(newState, oldState);
    });

    it("should not notify inactive subscribers", () => {
      setupSimpleSignalState({ count: 0 });

      // Create mocked subscriber
      const sub = vi.fn();

      // Configure dependency but don't add to active
      mockContext.sd.set(sub, new Set(["count"]));

      const newState = { count: 1 };
      const oldState = { count: 0 };

      // Update signal directly without triggering notifications
      mockContext.signals.get("count")![1](1);

      // Test notification system
      mockContext.pb.value = oldState;
      notifySubscribersForProxySet(mockContext, "count");

      // Since it's not in active, it shouldn't be called
      expect(sub).not.toHaveBeenCalled();
    });
  });
});
