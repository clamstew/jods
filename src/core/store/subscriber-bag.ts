/** Multi-store connect bag — fine-grained deps on every store in one paint. */
export let subscriberBag: (() => void)[] | null = null;
let bagReleases: (() => void)[] | null = null;

export function withSubscriberBag(fn: () => void): (() => void)[] {
  const prevBag = subscriberBag;
  const prevRel = bagReleases;
  const bag: (() => void)[] = (subscriberBag = []);
  bagReleases = [];
  try {
    fn();
    return bag;
  } finally {
    // Restore outer bag so nested JodsElement connect cannot null the parent.
    subscriberBag = prevBag;
    const r = bagReleases;
    bagReleases = prevRel;
    if (r) for (const x of r) x();
  }
}

export function deferBagBusyRelease(release: () => void): void {
  if (bagReleases) bagReleases.push(release);
  else release();
}

export function runWithSubscriberBag(
  bag: (() => void)[],
  fn: () => void
): void {
  const p = subscriberBag;
  subscriberBag = bag;
  // Drop previously tracked keys/foreign signals so conditional branches
  // (tabs, show/hide) do not keep notifying after they stop being read.
  for (let i = 0; i < bag.length; i++) {
    const clr = (bag[i] as any)._clr;
    if (typeof clr === "function") clr();
  }
  try {
    fn();
  } finally {
    subscriberBag = p;
  }
}
