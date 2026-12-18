let cur: (() => void) | null = null;
export const getCurrentSubscriber = () => cur;
export const setCurrentSubscriber = (fn: (() => void) | null) => {
  cur = fn;
};

export let subscriberBag: any = null;
export let bagCollecting = false;
export let installBag: any = null;

const install = (t: any, c: any, s: any, d: any) => {
  t.a = () => (c.sd.get(s)?.clear(), c.globals.delete(s), d(t, t._fx));
  t.b = () => [[...(c.sd.get(s) || [])], [...(t._fx || [])], c.globals.has(s)];
  t.c = (p: any) => {
    if (!c.active.has(s)) return;
    let e = c.sd.get(s) || new Set(),
      f = t._fx || (t._fx = new Set());
    c.sd.set(s, e);
    e.clear();
    for (let k of p[0]) e.add(k);
    for (let x of f) x.delete(t);
    f.clear();
    for (let x of p[1]) {
      x.add(t);
      f.add(x);
    }
    if (p[2]) c.globals.add(s);
    else c.globals.delete(s);
  };
  t.d = () => c.globals.has(s) | c.sd.get(s)?.size | t._fx?.size;
};

export function withSubscriberBag(fn: () => void) {
  installBag = install;
  let p = subscriberBag,
    c = bagCollecting,
    bag: any = (subscriberBag = []);
  bag.r = [];
  bagCollecting = true;
  try {
    fn();
    return bag;
  } finally {
    subscriberBag = p;
    bagCollecting = c;
    for (let f of bag.r) f();
  }
}

export function deferBagBusyRelease(release: () => void) {
  if (bagCollecting) subscriberBag.r.push(release);
  else release();
}

export function runWithSubscriberBag(list: any[], fn: () => any) {
  let p = subscriberBag,
    c = bagCollecting,
    s = cur,
    snaps: any[] = [],
    had = 0;
  subscriberBag = list;
  bagCollecting = false;
  cur = null;
  for (let i = 0; i < list.length; i++) {
    let v = list[i].b();
    snaps[i] = v;
    if (v[0].length | v[1].length | v[2]) had = 1;
  }
  if (had) list.forEach((t: any) => t.a());
  try {
    fn();
  } finally {
    if (!list.some((t: any) => t.d())) {
      if (had) list.forEach((t: any, i: number) => t.c(snaps[i]));
      else list.forEach((t: any) => t.c([[], [], 1]));
    }
    subscriberBag = p;
    bagCollecting = c;
    cur = s;
  }
}
