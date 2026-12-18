/** Multi-store connect bag — fine-grained deps on every store in one paint. */
import { getCurrentSubscriber, setCurrentSubscriber } from "./signal";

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
    // Restore outer bag so nested JodsElement connect cannot null the parent.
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
    if (s && (s.deps.length > 0 || s.fx.length > 0 || s.global)) return true;
  }
  return false;
}

/**
 * Paint-time dependency tracking (not connect-time collection).
 * Snapshots deps, clears when prior deps exist, runs `fn`.
 * - Throw: merge prior + newly-read keys (keep the key that caused the throw).
 * - Empty successful paint: restore prior or become global.
 * Nested calls save/restore the outer bag so child elements track independently.
 * Clears `currentSubscriber` so mounting inside an outer subscribe() does not
 * register child reads on the outer tracker.
 * `fn` should return `false` when render threw.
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
  for (let i = 0; i < bag.length; i++) {
    snaps.push(snapBagTracker(bag[i]));
  }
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
        // Keep keys read before the throw; re-add anything from the prior snap.
        for (let i = 0; i < bag.length; i++) {
          mergeBagTracker(bag[i], snaps[i]);
        }
      } else if (!bagHasDeps(bag)) {
        for (let i = 0; i < bag.length; i++) {
          const g = (bag[i] as any)._ensureGlobal;
          if (typeof g === "function") g();
        }
      }
    } else if (!bagHasDeps(bag)) {
      if (hadPrior) {
        for (let i = 0; i < bag.length; i++) {
          restoreBagTracker(bag[i], snaps[i]);
        }
      } else {
        for (let i = 0; i < bag.length; i++) {
          const g = (bag[i] as any)._ensureGlobal;
          if (typeof g === "function") g();
        }
      }
    }
    subscriberBag = p;
    bagCollecting = prevCollecting;
    setCurrentSubscriber(prevSub);
  }
}
