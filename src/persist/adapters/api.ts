import type { PersistStorage } from "../types";

/**
 * Creates a REST API storage adapter that implements the PersistStorage interface.
 *
 * @param endpoint - The base API endpoint for state storage
 * @param authToken - Optional authentication token for API requests
 * @param options - Optional configuration for request behavior
 * @returns A storage adapter compatible with persist()
 *
 * @example
 * ```js
 * import { store } from "jods";
import { persist } from "jods/persist";
 * import { createAPIStorage } from "jods/persist/adapters/api";
 *
 * const userStore = store({ name: "User", preferences: {} });
 * const apiStorage = createAPIStorage(
 *   "https://api.example.com/state",
 *   "user-auth-token"
 * );
 *
 * persist(apiStorage, userStore, { key: "user" });
 * ```
 */
export function createAPIStorage(
  endpoint: string,
  authToken?: string,
  options?: {
    headers?: Record<string, string>;
    timeout?: number;
    retries?: number;
  }
): PersistStorage {
  const defaultHeaders = {
    "Content-Type": "application/json",
    ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    ...(options?.headers || {}),
  };

  const request = (key: string, init?: RequestInit) =>
    fetch(`${endpoint}/${key}`, {
      ...init,
      headers: defaultHeaders,
      // Old browsers have no AbortSignal.timeout(). There the option does nothing.
      ...(options?.timeout && {
        signal: AbortSignal.timeout?.(options.timeout),
      }),
    });

  return {
    async getItem(key) {
      try {
        const response = await request(key);

        if (!response.ok) {
          if (response.status === 404) {
            return null; // Item not found
          }
          throw new Error(`API error: ${response.status}`);
        }

        const data = await response.text();
        return data;
      } catch (error) {
        // Not the same as "nothing stored": persist() would save over it
        console.error("Failed to get item:", error);
        throw error;
      }
    },

    async setItem(key, value) {
      try {
        const response = await request(key, { method: "PUT", body: value });

        if (!response.ok) {
          throw new Error(`API error: ${response.status}`);
        }
      } catch (error) {
        console.error("Failed to set item:", error);
        throw error;
      }
    },

    async removeItem(key) {
      try {
        const response = await request(key, { method: "DELETE" });

        if (!response.ok) {
          throw new Error(`API error: ${response.status}`);
        }
      } catch (error) {
        console.error("Failed to remove item:", error);
        throw error;
      }
    },
  };
}
