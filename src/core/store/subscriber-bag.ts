/** Multi-store connect bag — fine-grained deps on every store in one paint. */
import {
  getCurrentSubscriber,
  setCurrentSubscriber,
} from "./current-subscriber";

export let subscriberBag: (() => void)[] | null = null;
/** True only while `withSubscriberBag` collects connect-time subscribe()s. */
export let bagCollecting = false;
let bagReleases: (() => void)[] | null = null;

export function withSubscriberBag(fn: () => void): (() => void)[] {
  const prevBag = subscriberBag;
  const prevRel = bagReleases;
  const prevCollecting = bagCollecting;
  const bag: (() => void)[] = (subscriberBag = []);
  bagReleases = [];
  bagCollecting = true;
  try {
    fn();
    return bag;
  } finally {
    subscriberBag = prevBag;
    bagCollecting = prevCollecting;
    const r = bagReleases;
    bagReleases = prevRel;
    if (r) for (const x of r) x();
  }
}

export function deferBagBusyRelease(release: () => void): void {
  if (bagReleases) bagReleases.push(release);
  else release();
}

type DepSnap = {
  deps: string[];
  fx: Set<() => void>[];
  global: boolean;
};

function snapBagTracker(cb: () => void): DepSnap | null {
  const snap = (cb as any)._snap;
  return typeof snap === "function" ? snap() : null;
}

function restoreBagTracker(cb: () => void, s: DepSnap | null): void {
  if (!s) return;
  const restore = (cb as any)._restore;
  if (typeof restore === "function") restore(s);
}

function mergeBagTracker(cb: () => void, s: DepSnap | null): void {
  if (!s) return;
  const merge = (cb as any)._merge;
  if (typeof merge === "function") merge(s);
  else restoreBagTracker(cb, s);
}

function bagHasDeps(bag: (() => void)[]): boolean {
  for (let i = 0; i < bag.length; i++) {
    const has = (bag[i] as any)._hasDeps;
    if (typeof has === "function" ? has() : false) return true;
  }
  return false;
}

function snapHasDeps(snaps: (DepSnap | null)[]): boolean {
  for (let i = 0; i < snaps.length; i++) {
    const s = snaps[i];
    if (s && (s.deps.length || s.fx.length || s.global)) return true;
  }
  return false;
}

function globalize(bag: (() => void)[]): void {
  for (let i = 0; i < bag.length; i++) {
    const g = (bag[i] as any)._ensureGlobal;
    if (typeof g === "function") g();
  }
}

/**
 * Paint-time dep tracking used by `jods/element` (tree-shaken from `{ store }`).
 * Clears currentSubscriber so mount-inside-subscribe does not pollute outer.
 */
export function runWithSubscriberBag(
  bag: (() => void)[],
  fn: () => boolean | void
): void {
  const p = subscriberBag;
  const prevCollecting = bagCollecting;
  const prevSub = getCurrentSubscriber();
  subscriberBag = bag;
  bagCollecting = false;
  setCurrentSubscriber(null);

  const snaps: (DepSnap | null)[] = [];
  for (let i = 0; i < bag.length; i++) snaps.push(snapBagTracker(bag[i]));
  const hadPrior = snapHasDeps(snaps);
  if (hadPrior) {
    for (let i = 0; i < bag.length; i++) {
      const clr = (bag[i] as any)._clr;
      if (typeof clr === "function") clr();
    }
  }

  let ok = false;
  try {
    ok = fn() !== false;
  } finally {
    if (!ok) {
      if (hadPrior) {
        for (let i = 0; i < bag.length; i++) mergeBagTracker(bag[i], snaps[i]);
      } else if (!bagHasDeps(bag)) globalize(bag);
    } else if (!bagHasDeps(bag)) {
      if (hadPrior) {
        for (let i = 0; i < bag.length; i++) restoreBagTracker(bag[i], snaps[i]);
      } else globalize(bag);
    }
    subscriberBag = p;
    bagCollecting = prevCollecting;
    setCurrentSubscriber(prevSub);
  }
}
