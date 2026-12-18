import { Signal } from "../../types";

let currentSubscriber: (() => void) | null = null;

export const getCurrentSubscriber = () => currentSubscriber;

export const setCurrentSubscriber = (fn: (() => void) | null) => {
  currentSubscriber = fn;
};

/** Stubs kept so `computed` still typechecks when batch is not in the store graph. */
export function isSignalNotificationDeferred(): boolean {
  return false;
}
export function beginSignalNotificationDeferral(): void {}
export function endSignalNotificationDeferral(): void {}
export function queueSignalSubscribers(
  _read: (() => unknown) & { subscribers?: Set<() => void> }
): void {}
export function flushDeferredSignalNotifications(): void {}
export function resetSignalNotificationDeferral(): void {}

export function createSignal<T>(initialValue: T): Signal<T> {
  let value = initialValue;
  const subscribers = new Set<() => void>();

  function read(): T {
    if (currentSubscriber !== null) {
      subscribers.add(currentSubscriber);
    }
    (read as any).subscribers = subscribers;
    return value;
  }

  function write(newValue: T): boolean {
    if (Object.is(value, newValue)) return false;
    value = newValue;
    if (subscribers.size === 0) return true;
    for (const callback of [...subscribers]) callback();
    return true;
  }

  return [read, write];
}
