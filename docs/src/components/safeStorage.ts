/**
 * localStorage that never throws. Some browsers refuse it: all cookies blocked,
 * a sandboxed frame, storage turned off. Then nothing is saved, and the page still works.
 */
function box(): Storage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

export const safeStorage = {
  getItem(key: string): string | null {
    try {
      return box()?.getItem(key) ?? null;
    } catch {
      return null;
    }
  },
  setItem(key: string, value: string): void {
    try {
      box()?.setItem(key, value);
    } catch {
      // not saved
    }
  },
  removeItem(key: string): void {
    try {
      box()?.removeItem(key);
    } catch {
      // nothing to remove
    }
  },
};
