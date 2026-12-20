/**
 * Lean `sessionStorage` persistence (`jods/persist/session`).
 * Store-first API; SSR and blocked storage return a no-op unsubscribe.
 */
import {
  persistWebStorage,
  type WebPersistOptions,
} from "./web-storage";

export type { WebPersistOptions };

export function persist<T extends object>(
  store: T,
  options?: WebPersistOptions<T>
): () => void;
export function persist<T extends object>(
  store: T,
  key: string,
  options?: WebPersistOptions<T>
): () => void;
export function persist<T extends object>(
  store: T,
  keyOrOptions?: string | WebPersistOptions<T>,
  maybeOptions?: WebPersistOptions<T>
): () => void {
  return persistWebStorage("sessionStorage", store, keyOrOptions, maybeOptions);
}
