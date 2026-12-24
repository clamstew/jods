let cur: (() => void) | null = null; // cur: currentSubscriber
export const getCurrentSubscriber = () => cur;
export const setCurrentSubscriber = (fn: (() => void) | null) => {
  cur = fn;
};

export let subscriberBag: any = null;
export let installBag: any = null;

const install = (t: any, c: any, s: any, d: any) => { // t: trackingCallback; c: subscriptionContext; s: subscriber; d: detachFx
  t.k = c; // k: subscriptionContext
  t.a = () => (c.sd.get(s).clear(), c.globals.delete(s), d(t, t._fx)); // a: teardown deps; _fx: foreign subscription sets
  t.b = (x?: any) => [ // b: snapshot deps; x: alternate subscriber
    [...(c.sd.get(x || s) || [])],
    [...((x ? x._fx : t._fx) || [])],
    c.globals.has(x || s),
  ];
  t.c = (p: any) => { // c: restore deps; p: snapshot
    if (!c.active.has(s)) return;
    let f = t._fx || (t._fx = new Set()), w = t.__fw || t; // f: foreign fx sets; w: foreign wrapper; _fx: foreign subscription sets; __fw: foreign wrapper
    c.sd.set(s, new Set(p[0]));
    d(t, f);
    for (let x of p[1]) { // x: foreign subscriber set
      x.add(x._c ? t : w); // _c: computed subscriber-set tag
      f.add(x);
    }
    if (p[2]) c.globals.add(s);
    else c.globals.delete(s);
  };
};

export function withSubscriberBag(fn: () => void) {
  installBag = install;
  let p = subscriberBag, bag: any = (subscriberBag = []); // p: previous subscriberBag
  bag.r = []; // r: finally callbacks
  try { fn(); } finally {
    subscriberBag = p;
    for (let f of bag.r) f(); // f: finally callback
  }
  return bag;
}

export function runWithSubscriberBag(list: any[], fn: () => any) {
  let s = cur, bag: any = () => { for (let t of list) t(); }; // s: previous currentSubscriber; t: trackingCallback
  cur = bag;
  bag._j = 1; // _j: jods store tracker
  for (let t of list) {
    t.k.cbMap.set(bag, bag);
    t.k.active.add(bag);
    t.s = t.b(); // s: saved snapshot
    t.a();
  }
  try { fn(); } finally {
    let rec = (bag._fx || []).size || bag.rec; // rec: retrack needed; bag.rec: recorded own-store dependency; _fx: foreign subscription sets
    for (let t of list) {
      t.c(rec ? t.b(bag) : t.s);
      t.k.sd.delete(bag);
      t.k.globals.delete(bag);
      t.k.cbMap.delete(bag);
      t.k.active.delete(bag);
    }
    for (let set of bag._fx || []) set.delete(bag); // _fx: foreign subscription sets
    cur = s;
  }
}

// A row of a list does not subscribe. It writes down what it reads (object, key, value)
// and is out of date when one of these values is different now.
export let reads: any[] | null = null; // reads: list of the running drawing
export const setReads = (list: any[] | null) => {
  reads = list;
};
export const KEYS = /*#__PURE__*/ Symbol(); // KEYS: "which keys are there" in a list of reads
export const painters = new Set<() => void>(); // painters: elements to check after a write
export let writes = 0; // writes: number of writes to any store
let due = 0; // due: a check is on its way
export const wrote = () => {
  writes++;
  if (!painters.size || due) return;
  due = 1;
  queueMicrotask(() => {
    due = 0;
    for (const check of [...painters]) if (painters.has(check)) check();
  });
};
// rows: how lists of a store make rows while `a`, an element, draws. Set by `jods/element`.
export const rows: { map?: any; constructor?: any; a?: any } = {} as any;
