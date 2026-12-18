/** Multi-store connect bag — fine-grained deps on every store in one paint. */
export let subscriberBag: (() => void)[] | null = null;
let bagReleases: (() => void)[] | null = null;

export function withSubscriberBag(fn: () => void): (() => void)[] {
  const bag: (() => void)[] = (subscriberBag = []);
  bagReleases = [];
  try {
    fn();
    return bag;
  } finally {
    subscriberBag = null;
    const r = bagReleases;
    bagReleases = null;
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
  try {
    fn();
  } finally {
    subscriberBag = p;
  }
}
