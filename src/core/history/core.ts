import { Store, StoreState } from "../store";
import { diff } from "../diff";
import { DiffResult } from "../../types";
import { debug } from "../../utils/debug";
import { HistoryEntry, HistoryOptions, IHistory } from "./types";
import {
  getComputedKeys,
  getComputedDefinition,
  setStoreHistoryIndex,
  setNestedValue,
} from "../computed-registry";

/**
 * History implementation providing time-travel capabilities for stores
 */
export class History<T extends StoreState> implements IHistory<T> {
  private entries: HistoryEntry<T>[] = [];
  private currentIndex: number = -1;
  private maxEntries: number;
  private throttleMs: number;
  private active: boolean;
  private debugEnabled: boolean;
  private unsubscribe: (() => void) | null = null;
  private store: T & Store<T>;
  private isTimeTraveling = false;
  // private lastUpdateTime = 0;
  // private pendingUpdate = false;
  // Keep track of last processed state to avoid duplicate entries
  private lastProcessedState: string = "";
  // Detached snapshot of the last state history observed. In-place array
  // mutations can rewrite the subscriber `prev` object before this callback.
  private observedState: string = "";
  private aliasArmed = false;

  constructor(store: T & Store<T>, options: HistoryOptions = {}) {
    this.store = store;
    this.maxEntries = options.maxEntries || 50;
    this.throttleMs = options.throttleMs || 0;
    // Default active: importing jods/history opts into recording (undo/redo in
    // production too). Pass `{ active: false }` to disable. Do not key off
    // NODE_ENV — the library build replaces it with "production", which would
    // silently disable history in every consumer bundle. (#106)
    this.active = options.active ?? true;
    // Gate debug so production builds can DCE debug.log paths. (#103)
    this.debugEnabled =
      process.env.NODE_ENV !== "production" && (options.debug ?? false);

    if (this.active) {
      // Record initial state immediately
      const initialState = store.getState();
      this.lastProcessedState = JSON.stringify(initialState);
      this.observedState = this.lastProcessedState;

      // Debug log
      if (process.env.NODE_ENV !== "production" && this.debugEnabled) {
        debug.log("history", "Initial state:", initialState);
      }

      // Add initial state as first entry
      this.addEntry(initialState, null);

      // Subscribe to store changes - global subscriber to catch all signal changes
      this.unsubscribe = store.subscribe((newState, prevState) => {
        if (this.isTimeTraveling) {
          if (process.env.NODE_ENV !== "production" && this.debugEnabled) {
            debug.log("history", "Ignoring update during time travel");
          }
          return;
        }

        // In signal-based store, we need to get the full state
        const currentState = store.getState();
        const currentStateJson = JSON.stringify(currentState);
        const prevStateJson = prevState ? JSON.stringify(prevState) : "";
        const prevOverwritten =
          !!prevState &&
          prevStateJson === currentStateJson &&
          History.sharesContainer(prevState, currentState);

        // The first in-place mutation can rewrite `prev` to the new contents.
        // Match main: skip that overwritten snapshot, but remember it so the
        // next mutation compares against a detached copy.
        if (
          prevOverwritten &&
          currentStateJson !== this.observedState &&
          !this.aliasArmed
        ) {
          this.aliasArmed = true;
          this.observedState = currentStateJson;
          this.lastProcessedState = currentStateJson;
          return;
        }
        if (!prevOverwritten) this.aliasArmed = false;

        // Check if we've already processed this exact state to avoid duplicate entries
        if (currentStateJson === this.lastProcessedState) {
          if (process.env.NODE_ENV !== "production" && this.debugEnabled) {
            debug.log("history", "Duplicate state detected, skipping");
          }
          return;
        }

        if (process.env.NODE_ENV !== "production" && this.debugEnabled) {
          debug.log(
            "history",
            "Store updated:",
            currentState,
            "Previous:",
            prevState
          );
        }

        const previousSnapshot = prevOverwritten
          ? (JSON.parse(this.observedState) as T)
          : prevState;

        // Update the last processed state
        this.lastProcessedState = currentStateJson;
        this.observedState = currentStateJson;

        // Capture current state
        this.captureCurrentState(previousSnapshot);
      });
    }
  }

  // Capture the current state and add it to history if it's different
  private captureCurrentState(prevState?: T): void {
    // Get current state
    const currentState = this.store.getState();

    if (process.env.NODE_ENV !== "production" && this.debugEnabled) {
      debug.log("history", "Capturing state:", currentState);
    }

    // Find last entry or use prevState
    const previousEntry =
      this.entries.length > 0 ? this.entries[this.currentIndex] : null;

    const previousState =
      prevState || (previousEntry ? previousEntry.state : null);

    if (!previousState) {
      if (process.env.NODE_ENV !== "production" && this.debugEnabled) {
        debug.log("history", "No previous state, adding entry directly");
      }
      this.addEntry(currentState, null);
      return;
    }

    // Normal mode - check if state actually changed
    const currentJson = JSON.stringify(currentState);
    const prevJson = JSON.stringify(previousState);

    if (currentJson === prevJson) {
      if (process.env.NODE_ENV !== "production" && this.debugEnabled) {
        debug.log("history", "State unchanged, skipping");
      }
      return;
    }

    // Calculate diff
    const diffResult = diff(previousState, currentState);

    if (process.env.NODE_ENV !== "production" && this.debugEnabled) {
      debug.log("history", "Adding entry with diff:", diffResult);
    }

    // Add new entry
    this.addEntry(currentState, diffResult as DiffResult);
  }

  private addEntry(state: T, diffObj: DiffResult | null): void {
    // Create a deep clone of the state to ensure immutability
    const stateCopy = JSON.parse(JSON.stringify(state));

    const entry: HistoryEntry<T> = {
      state: stateCopy,
      timestamp: Date.now(),
    };

    if (diffObj) {
      entry.diff = diffObj;
    }

    // If we're in the middle of the history, truncate future entries
    if (this.currentIndex < this.entries.length - 1) {
      this.entries = this.entries.slice(0, this.currentIndex + 1);
    }

    // Add the new entry
    this.entries.push(entry);
    this.currentIndex = this.entries.length - 1;

    // Update the store's history index in the computed registry
    // This allows computed definitions to be versioned with history
    setStoreHistoryIndex(this.store, this.currentIndex);

    if (process.env.NODE_ENV !== "production" && this.debugEnabled) {
      debug.log("history", `Added entry ${this.currentIndex}:`, entry);
      debug.log("history", `Total entries: ${this.entries.length}`);
    }

    // Regular behavior - Remove oldest entries if we exceed maxEntries
    if (this.entries.length > this.maxEntries) {
      const overflow = this.entries.length - this.maxEntries;
      this.entries = this.entries.slice(overflow);
      this.currentIndex = this.entries.length - 1;

      if (process.env.NODE_ENV !== "production" && this.debugEnabled) {
        debug.log("history", `Removed ${overflow} oldest entries`);
      }
    }
  }

  private static sharesContainer(prev: object, current: object): boolean {
    for (const key of Object.keys(current)) {
      const value = (current as any)[key];
      if (value !== null && typeof value === "object" && (prev as any)[key] === value)
        return true;
    }
    return false;
  }

  /**
   * Travel to a specific point in history
   */
  travelTo(index: number): void {
    if (
      index < 0 ||
      index >= this.entries.length ||
      index === this.currentIndex ||
      !this.active
    ) {
      if (process.env.NODE_ENV !== "production" && this.debugEnabled) {
        debug.log("history", `Invalid travel to ${index}`);
      }
      return;
    }

    this.isTimeTraveling = true;

    try {
      const targetEntry = this.entries[index];

      if (process.env.NODE_ENV !== "production" && this.debugEnabled) {
        debug.log("history", `Traveling to index ${index}:`, targetEntry.state);
      }

      // Create clean copy to avoid reference issues
      const stateCopy = JSON.parse(JSON.stringify(targetEntry.state));

      // Update store state
      this.store.setState(stateCopy);

      // Update last processed state to avoid duplicate entries
      this.lastProcessedState = JSON.stringify(stateCopy);
      this.observedState = this.lastProcessedState;
      this.aliasArmed = false;

      // Update the current index
      this.currentIndex = index;

      // Re-apply computed property definitions that were active at this history index
      // This ensures computed properties work correctly after time-travel
      this.restoreComputedProperties(index);
    } catch (error) {
      debug.error("history", "Travel error:", error);
    } finally {
      // Use setTimeout to ensure this happens after any state updates
      setTimeout(() => {
        this.isTimeTraveling = false;
        if (process.env.NODE_ENV !== "production" && this.debugEnabled) {
          debug.log("history", "Time travel complete");
        }
      }, 10);
    }
  }

  /**
   * Restore computed properties after time-travel.
   * Re-applies computed definitions that were active at the given history index.
   * Supports both direct properties and nested paths (e.g., "stats.total").
   */
  private restoreComputedProperties(historyIndex: number): void {
    // Update the store's history index in the registry
    setStoreHistoryIndex(this.store, historyIndex);

    // Get all computed property paths for this store
    const computedPaths = getComputedKeys(this.store);

    if (this.debugEnabled && computedPaths.length > 0) {
      debug.log(
        "history",
        `Restoring ${computedPaths.length} computed properties:`,
        computedPaths
      );
    }

    // Re-apply each computed definition
    for (const path of computedPaths) {
      const computedValue = getComputedDefinition(this.store, path, historyIndex);

      if (computedValue) {
        // Check if this is a nested path
        if (path.includes(".")) {
          // Use setNestedValue for nested paths like "stats.total"
          setNestedValue(this.store, path, computedValue);
        } else {
          // Direct property assignment
          (this.store as any)[path] = computedValue;
        }

        if (process.env.NODE_ENV !== "production" && this.debugEnabled) {
          debug.log("history", `Restored computed property: ${path}`);
        }
      }
    }
  }

  /**
   * Go back one step in history
   */
  back(): void {
    if (this.currentIndex > 0) {
      if (process.env.NODE_ENV !== "production" && this.debugEnabled) {
        debug.log(
          "history",
          `Going back from ${this.currentIndex} to ${this.currentIndex - 1}`
        );
      }
      this.travelTo(this.currentIndex - 1);
    }
  }

  /**
   * Go forward one step in history
   */
  forward(): void {
    if (this.currentIndex < this.entries.length - 1) {
      if (process.env.NODE_ENV !== "production" && this.debugEnabled) {
        debug.log(
          "history",
          `Going forward from ${this.currentIndex} to ${this.currentIndex + 1}`
        );
      }
      this.travelTo(this.currentIndex + 1);
    }
  }

  /**
   * Get all history entries
   */
  getEntries(): HistoryEntry<T>[] {
    return this.entries;
  }

  /**
   * Get the current index in history
   */
  getCurrentIndex(): number {
    return this.currentIndex;
  }

  /**
   * Clear all history entries except the current one
   */
  clear(): void {
    if (this.currentIndex >= 0) {
      const currentEntry = this.entries[this.currentIndex];
      this.entries = [currentEntry];
      this.currentIndex = 0;

      if (process.env.NODE_ENV !== "production" && this.debugEnabled) {
        debug.log("history", "Cleared all entries except current");
      }
    } else {
      this.entries = [];
      this.currentIndex = -1;

      if (process.env.NODE_ENV !== "production" && this.debugEnabled) {
        debug.log("history", "Cleared all entries");
      }
    }
  }

  /**
   * Remove subscription to store updates
   */
  destroy(): void {
    if (this.unsubscribe) {
      this.unsubscribe();
      this.unsubscribe = null;

      if (process.env.NODE_ENV !== "production" && this.debugEnabled) {
        debug.log("history", "Destroyed");
      }
    }
  }
}
