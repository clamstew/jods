/**
 * Configurable debug utility for jods.
 *
 * In production builds (`process.env.NODE_ENV === "production"`), this module
 * compiles down to a no-op object so call sites guarded with
 * `process.env.NODE_ENV !== "production"` are dropped by bundlers.
 *
 * In development/test, logging can be filtered by category via `configure()`.
 * `debug.configure()` remains callable in production but is a no-op.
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
  | "*";

export interface DebugOptions {
  enabled: boolean;
  categories: DebugCategory[];
}

export interface DebugApi {
  configure(newOptions: Partial<DebugOptions>): void;
  isEnabled(category: DebugCategory): boolean;
  log(category: DebugCategory, message: string, ...args: any[]): void;
  warn(category: DebugCategory, message: string, ...args: any[]): void;
  error(category: DebugCategory, message: string, ...args: any[]): void;
}

const noopDebug: DebugApi = {
  configure() {},
  isEnabled() {
    return false;
  },
  log() {},
  warn() {},
  error() {},
};

function createDebug(): DebugApi {
  const defaultOptions: DebugOptions = {
    enabled:
      process.env.NODE_ENV !== "production" && !process.env.GITHUB_ACTIONS,
    categories: ["*"],
  };

  let options = { ...defaultOptions };

  const api: DebugApi = {
    configure(newOptions: Partial<DebugOptions>): void {
      options = { ...options, ...newOptions };
    },

    isEnabled(category: DebugCategory): boolean {
      if (!options.enabled) return false;
      return (
        options.categories.includes("*") ||
        options.categories.includes(category)
      );
    },

    log(category: DebugCategory, message: string, ...args: any[]): void {
      if (api.isEnabled(category)) {
        console.log(`[jods:${category}] ${message}`, ...args);
      }
    },

    warn(category: DebugCategory, message: string, ...args: any[]): void {
      if (api.isEnabled(category)) {
        console.warn(`[jods:${category}] ${message}`, ...args);
      }
    },

    error(category: DebugCategory, message: string, ...args: any[]): void {
      if (api.isEnabled(category)) {
        console.error(`[jods:${category}] ${message}`, ...args);
      }
    },
  };

  // Enable for tests automatically
  if (process.env.NODE_ENV === "test") {
    api.configure({ enabled: true });
  }

  // Parse DEBUG environment variable if available
  if (typeof process !== "undefined" && process.env.DEBUG) {
    if (process.env.DEBUG === "none") {
      api.configure({ enabled: false });
    } else {
      const categories = process.env.DEBUG.split(",") as DebugCategory[];
      api.configure({ categories });
    }
  }

  return api;
}

/**
 * Debug utility for controlled logging.
 * No-op object in production; full implementation otherwise.
 */
export const debug: DebugApi =
  process.env.NODE_ENV === "production" ? noopDebug : createDebug();
