/**
 * Configurable debug utility for jods.
 *
 * Production library builds (`process.env.NODE_ENV === "production"`, baked by
 * Vite `define` during `vite build`) ship a no-op object. Call sites stay as
 * plain `debug.log/warn/error(...)` in source; `vite.strip-debug.js` removes
 * those calls (and their string args) from the published bundle in one place.
 */

export type DebugCategory =
  | "store"
  | "history"
  | "computed"
  | "diff"
  | "json"
  | "react"
  | "preact"
  | "remix"
  | "persist"
  | "sync"
  | "batch"
  | "stream"
  | "*";

export interface DebugOptions {
  enabled: boolean;
  categories: DebugCategory[];
}

export interface Debug {
  configure(newOptions: Partial<DebugOptions>): void;
  isEnabled(category: DebugCategory): boolean;
  log(category: DebugCategory, message: string, ...args: any[]): void;
  warn(category: DebugCategory, message: string, ...args: any[]): void;
  error(category: DebugCategory, message: string, ...args: any[]): void;
}

const noop = (): void => {};
const noopFalse = (): boolean => false;

const productionDebug: Debug = {
  configure: noop as Debug["configure"],
  isEnabled: noopFalse as Debug["isEnabled"],
  log: noop as Debug["log"],
  warn: noop as Debug["warn"],
  error: noop as Debug["error"],
};

function createDebug(): Debug {
  let options: DebugOptions = {
    enabled:
      process.env.NODE_ENV !== "production" && !process.env.GITHUB_ACTIONS,
    categories: ["*"],
  };

  const api: Debug = {
    configure(newOptions) {
      options = { ...options, ...newOptions };
    },
    isEnabled(category) {
      if (!options.enabled) return false;
      return (
        options.categories.includes("*") ||
        options.categories.includes(category)
      );
    },
    log(category, message, ...args) {
      if (this.isEnabled(category)) {
        console.log(`[jods:${category}] ${message}`, ...args);
      }
    },
    warn(category, message, ...args) {
      if (this.isEnabled(category)) {
        console.warn(`[jods:${category}] ${message}`, ...args);
      }
    },
    error(category, message, ...args) {
      if (this.isEnabled(category)) {
        console.error(`[jods:${category}] ${message}`, ...args);
      }
    },
  };

  if (process.env.NODE_ENV === "test") {
    api.configure({ enabled: true });
  }

  if (typeof process !== "undefined" && process.env.DEBUG) {
    if (process.env.DEBUG === "none") {
      api.configure({ enabled: false });
    } else {
      api.configure({
        categories: process.env.DEBUG.split(",") as DebugCategory[],
      });
    }
  }

  return api;
}

/** No-op in production builds; full logger in development / Vitest. */
export const debug: Debug =
  process.env.NODE_ENV === "production" ? productionDebug : createDebug();
