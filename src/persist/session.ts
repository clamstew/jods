// Lean sessionStorage persistence. SSR and blocked storage return a no-op unsubscribe.
import {
  persistWebStorage,
  type WebPersistOptions,
} from "./web-storage";

export type { WebPersistOptions };

/**
 * `jods/persist/local` for sessionStorage: loads what is stored, then saves each change.
 * Damaged data is not loaded, and a full or blocked storage throws nothing.
 */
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
