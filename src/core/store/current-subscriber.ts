/** Tiny isolate so element paint can clear/restore without pulling signal.ts. */
let currentSubscriber: (() => void) | null = null;

export const getCurrentSubscriber = () => currentSubscriber;

export const setCurrentSubscriber = (fn: (() => void) | null) => {
  currentSubscriber = fn;
};
