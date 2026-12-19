let cur: (() => void) | null = null;
export const getCurrentSubscriber = () => cur;
export const setCurrentSubscriber = (fn: (() => void) | null) => {
  cur = fn;
};

export let subscriberBag: any = null;
export let bagCollecting = false;
export let installBag: any = null;

const install = (t: any, c: any, s: any, d: any) => {
  t.k = c;
  t.a = () => (c.sd.get(s).clear(), c.globals.delete(s), d(t, t._fx));
  t.b = () => [[...(c.sd.get(s) || [])], [...(t._fx || [])], c.globals.has(s)];
  t.c = (p: any) => {
    if (!p[0]) p = [[...(c.sd.get(p) || [])], [...(p._fx || [])], c.globals.has(p)];
    if (!c.active.has(s)) return;
    let f = t._fx || (t._fx = new Set()), w = t.__fw || t;
    c.sd.set(s, new Set(p[0]));
    d(t, f);
    for (let x of p[1]) {
      x.add(x._c ? t : w);
      f.add(x);
    }
    if (p[2]) c.globals.add(s);
    else c.globals.delete(s);
  };
};

export function withSubscriberBag(fn: () => void) {
  installBag = install;
  let p = subscriberBag, c = bagCollecting, bag: any = (subscriberBag = []);
  bag.r = [];
  bagCollecting = true;
  try { fn(); } finally {
    subscriberBag = p;
    bagCollecting = c;
    for (let f of bag.r) f();
  }
  return bag;
}

export function runWithSubscriberBag(list: any[], fn: () => any) {
  let s = cur, bag: any = () => { for (let t of list) t(); };
  cur = bag;
  bag._j = true;
  for (let t of list) {
    t.k.cbMap.set(bag, bag);
    t.k.active.add(bag);
    t.s = t.b();
    t.a();
  }
  try { fn(); } finally {
    let rec = bag._fx?.size || bag.rec;
    for (let t of list) {
      t.c(rec ? bag : t.s);
      t.k.sd.delete(bag);
      t.k.globals.delete(bag);
      t.k.cbMap.delete(bag);
      t.k.active.delete(bag);
    }
    for (let set of bag._fx || []) set.delete(bag);
    cur = s;
  }
}
