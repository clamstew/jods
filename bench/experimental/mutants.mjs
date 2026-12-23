// Break the core on purpose, one small change at a time, and see whether the randomised
// model check notices. usage: node mutants.mjs [--seeds N] [--only regex]
// Each mutant is a copy of src/experimental/core.ts with one replacement, bundled with the
// same model check (fuzz-run.mjs) and run in its own process with a time limit.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const here = new URL('.', import.meta.url).pathname;
const src = readFileSync(here + '../../src/experimental/core.ts', 'utf8');
const arg = (name, dflt) => { const i = process.argv.indexOf('--' + name); return i < 0 ? dflt : process.argv[i + 1]; };
const seeds = arg('seeds', '150');
const only = arg('only', '');

// [name, text to find (must occur exactly once), replacement]
const M = [
  ['set: a changed value is not reported', `      const x = peek(this, k);
      if (x !== undefined) dirty(x);
      if (!had && this.f & HAS_ITER) dirty(peek(this, ITER)!);`, `      if (!had && this.f & HAS_ITER) dirty(peek(this, ITER)!);`],
  ['set: a new key does not notify key iteration', `if (!had && this.f & HAS_ITER) dirty(peek(this, ITER)!);`, ``],
  ['set: compares with === instead of Object.is', `    if (had && is(old, v)) return true;
    t[k] = v;
    if (this.n !== undefined) {
      const x = peek(this, k);
      if (x !== undefined) dirty(x);
      if (!had`, `    if (had && old === v) return true;
    t[k] = v;
    if (this.n !== undefined) {
      const x = peek(this, k);
      if (x !== undefined) dirty(x);
      if (!had`],
  ['set: writing undefined to a missing key is ignored', `    const had = old !== undefined || k in t;
    if (had && is(old, v)) return true;
    t[k] = v;
    if (this.n !== undefined) {
      const x = peek(this, k);
      if (x !== undefined) dirty(x);
      if (!had`, `    const had = old !== undefined || k in t;
    if (is(old, v)) return true;
    t[k] = v;
    if (this.n !== undefined) {
      const x = peek(this, k);
      if (x !== undefined) dirty(x);
      if (!had`],
  ['set: a proxy is stored as a proxy (not unwrapped)', `      if (vm !== undefined) v = vm.t; // store raw values only`, ``],
  ['delete: key iteration is not notified', `      if (x !== undefined) dirty(x);
      if (this.f & HAS_ITER) dirty(peek(this, ITER)!);
    }
    wrote(this, old, undefined);`, `      if (x !== undefined) dirty(x);
    }
    wrote(this, old, undefined);`],
  ['delete: the key itself is not notified', `    if (this.n !== undefined) {
      const x = peek(this, k);
      if (x !== undefined) dirty(x);
      if (this.f & HAS_ITER) dirty(peek(this, ITER)!);
    }
    wrote(this, old, undefined);`, `    if (this.n !== undefined) {
      if (this.f & HAS_ITER) dirty(peek(this, ITER)!);
    }
    wrote(this, old, undefined);`],
  ['has: `in` is not tracked', `    if (activeSub !== undefined) track(this, k);
    return k in t;`, `    return k in t;`],
  ['ownKeys: key iteration is not tracked', `    if (activeSub !== undefined) track(this, ITER);
    return Reflect.ownKeys(t);`, `    return Reflect.ownKeys(t);`],
  ['array set: length is not notified when an index write grows it', `      if (!shrink && t.length !== len) {
        const ln = peek(this, "length");
        if (ln !== undefined) dirty(ln);
      }`, ``],
  ['array set: truncated slots are not notified', `if (typeof i === "string" && +i >= v && +i < len && i in t) dirty(n);`, ``],
  ['array set: iteration is not notified', `        if (ln !== undefined) dirty(ln);
      }
      if (this.f & HAS_ITER) dirty(peek(this, ITER)!);`, `        if (ln !== undefined) dirty(ln);
      }`],
  ['array set: truncated elements keep their parent link', `for (let i = 0; i < gone.length; i++) orphan(gone[i], this);`, ``],
  ['mutators: tracked slots are not notified', `        if (!is(seen[i + 1], t[k]) || seen[i + 2] !== k in t) dirty(seen[i]);`, ``],
  ['mutators: a slot is compared by value only (hole = undefined)', `        if (!is(seen[i + 1], t[k]) || seen[i + 2] !== k in t) dirty(seen[i]);`, `        if (!is(seen[i + 1], t[k])) dirty(seen[i]);`],
  ['mutators: iteration is not notified', `      }
    if (m.f & HAS_ITER) dirty(peek(m, ITER)!);
    stamp(m);`, `      }
    stamp(m);`],
  ['mutators: no version stamp', `    if (m.f & HAS_ITER) dirty(peek(m, ITER)!);
    stamp(m);`, `    if (m.f & HAS_ITER) dirty(peek(m, ITER)!);`],
  ['mutators: push/unshift do not link new children', `      else if (!reorder) for (let i = 0; i < a.length; i++) adoptValue(a[i], m);`, ``],
  ['mutators: splice does not unlink removed children', `        for (let i = 0; i < res.length; i++) orphan(res[i], m);
        for (let i = 2;`, `        for (let i = 2;`],
  ['mutators: pop/shift do not unlink the removed child', `      } else if (name === "pop" || name === "shift") orphan(res, m);
      else if`, `      } else if`],
  ['mutators: sort that changes nothing still notifies', `      for (let i = 0; i < len && !changed; i++)
        changed = !is(before[i], t[i]) || i in before !== i in t;`, `      changed = true;`],
  ['mutators: arguments are not unwrapped', `  for (let i = 0; i < a.length; i++) a[i] = unwrap(a[i]);
  if (name === "sort") wrapCompare(a);`, `  if (name === "sort") wrapCompare(a);`],
  ['mutators: sort comparator receives raw objects', `  if (name === "sort") wrapCompare(a);`, ``],
  ['mutators: return the raw array instead of the proxy', `  return res === t ? m.p : spliced ? res.map(wrapValue) : wrapValue(res);`, `  return res === t ? t : spliced ? res.map(wrapValue) : wrapValue(res);`],
  ['mutators: removed elements are returned raw', `  return res === t ? m.p : spliced ? res.map(wrapValue) : wrapValue(res);`, `  return res === t ? m.p : res;`],
  ['iteration: callbacks receive raw elements', `const res = native.call(m.t, (v: any, i: number) => fn.call(self, wrapValue(v), i, p));`, `const res = native.call(m.t, (v: any, i: number) => fn.call(self, v, i, p));`],
  ['iteration: map/forEach/... do not track', `methods(
  "forEach map filter find findIndex findLast findLastIndex some every flatMap",
  (m, a, native, name) => {
    if (activeSub !== undefined) track(m, ITER);`, `methods(
  "forEach map filter find findIndex findLast findLastIndex some every flatMap",
  (m, a, native, name) => {`],
  ['iteration: for-of does not track', `  const t = m.t;
  if (activeSub !== undefined) track(m, ITER);
  let i = 0;`, `  const t = m.t;
  let i = 0;`],
  ['iteration: concat does not track the other array', `      if (activeSub !== undefined && name === "concat") track(am, ITER);`, ``],
  ['iteration: at(-1) does not track length', `    if (activeSub !== undefined) track(m, "length");
    i += t.length;`, `    i += t.length;`],
  ['track: predicted link is matched by key only', `    if (d.o === m && d.k === k) {
      next.v = runId;`, `    if (d.k === k) {
      next.v = runId;`],
  ['track: predicted link is matched by owner only', `    if (d.o === m && d.k === k) {
      next.v = runId;`, `    if (d.o === m) {
      next.v = runId;`],
  ['track: tail shortcut matches by key only', `    if (d.o === m && d.k === k) return;`, `    if (d.k === k) return;`],
  ['purge: stale dependencies are never dropped', `function purge(sub: Sub): void {
  const tail = sub.t;`, `function purge(sub: Sub): void {
  if (!(sub.f & STOPPED)) return;
  const tail = sub.t;`],
  ['purge: the dependency keeps a dangling last-subscriber pointer', `    if (n !== undefined) n.ps = p;
    else dep.e = p;`, `    if (n !== undefined) n.ps = p;`],
  ['unwatched: an emptied node stays on its object', `    let x = m.n as Node | undefined;
    if (x === n) m.n = n.x;`, `    let x = m.n as Node | undefined;
    if (x === n && false) m.n = n.x;`],
  ['unwatched: a released computed is not marked dirty', `      c.f |= DIRTY;
      c.t = undefined;
      purge(c);`, `      c.t = undefined;
      purge(c);`],
  ['drain: effects are marked but not queued', `        if (!(f & PENDING)) enqueue(sub as Effect);
      } else if (!(f & PENDING)) mark((sub as Computed).s);`, `      } else if (!(f & PENDING)) mark((sub as Computed).s);`],
  ['drain: subscribers of a dirty computed are not marked', `      } else if (!(f & PENDING)) mark((sub as Computed).s);`, `      }`],
  ['drain: the epoch does not move', `  // Subscribers are about to learn about these versions; later writes need new ones.
  epoch++;`, ``],
  ['mark: does not go through computed chains', `    if (f & EFFECT) enqueue(sub as Effect);
    else mark((sub as Computed).s);`, `    if (f & EFFECT) enqueue(sub as Effect);`],
  ['confirm: a changed computed does not confirm its subscribers', `  confirm(c.s);
  return true;
}`, `  return true;
}`],
  ['refresh: no equality cut-off', `    if (!(f & FAILED) && is(old, c.v)) return false;`, ``],
  ['refresh: a pending computed is never recomputed', `    const changed = checkDirty(c);
    f = c.f &= ~RUNNING;`, `    const changed = false;
    f = c.f &= ~RUNNING;`],
  ['checkDirty: always false', `    if (dep.f & (DIRTY | PENDING) && refresh(dep as Computed)) return true;`, `    if (dep.f & (DIRTY | PENDING) && refresh(dep as Computed)) return false;`],
  ['checkDirty: always true (no glitch filtering)', `    if (sub.f & DIRTY) return true;
  }
  return false;`, `    if (sub.f & DIRTY) return true;
  }
  return true;`],
  ['readComputed: pending writes are not drained first', `function readComputed(c: Computed, self: any): any {
  if (dirtyHead !== undefined) drain();`, `function readComputed(c: Computed, self: any): any {`],
  ['readComputed: the reader is not linked', `  if (activeSub !== undefined) link(c, activeSub);
  if (c.f & (DIRTY | PENDING)) refresh(c);`, `  if (c.f & (DIRTY | PENDING)) refresh(c);`],
  ['flush: the first error stops the other subscribers', `      try {
        runEffect(e);
      } catch (err) {
        if (!failed) {
          failed = true;
          error = err;
        }
      }`, `      runEffect(e);`],
  ['flush: errors are swallowed', `  if (failed) throw error;`, ``],
  ['settle: queued effects are forgotten when nothing is dirty', `  if (batchDepth === 0 && (dirtyHead !== undefined || queueHead !== undefined)) {`, `  if (batchDepth === 0 && dirtyHead !== undefined) {`],
  ['settle: delivers inside a batch', `  if (batchDepth === 0 && (dirtyHead !== undefined || queueHead !== undefined)) {`, `  if (dirtyHead !== undefined || queueHead !== undefined) {`],
  ['start: a first-run throw leaves the subscription alive', `  } catch (err) {
    stop(e);
    throw err;
  } finally {
    if (!--batchDepth) settle();
  }
  return () => stop(e);`, `  } finally {
    if (!--batchDepth) settle();
  }
  return () => stop(e);`],
  ['start: pending writes are not drained before the first run', `  // Writes it is about to read are not news to it: push them out first.
  if (dirtyHead !== undefined) drain();`, ``],
  ['stop: dependencies are kept', `  if (!running) {
    e.t = undefined;
    purge(e);
  }`, ``],
  ['collect: after a throw, all old dependencies are kept', `  try {
    return sub.fn.call(self);
  } finally {
    activeSub = prevSub;
    runId = prevRun;
    sub.f &= ~RUNNING;
    if (sub.f & STOPPED) sub.t = undefined;
    purge(sub);
  }`, `  let ok = false;
  try {
    const r = sub.fn.call(self);
    ok = true;
    return r;
  } finally {
    activeSub = prevSub;
    runId = prevRun;
    sub.f &= ~RUNNING;
    if (sub.f & STOPPED) sub.t = undefined;
    if (ok || sub.f & STOPPED) purge(sub);
  }`],
  ['stamp: does not reach the parents', `    const u = m.u;
    if (u !== undefined) {
      if (isArray(u)) for (let i = 0; i < u.length; i++) stamp(u[i]);
      else stamp(u);
    }
  }
}

/** A computed may`, `  }
}

/** A computed may`],
  ['stamp: reaches only the first parent', `      if (isArray(u)) for (let i = 0; i < u.length; i++) stamp(u[i]);
      else stamp(u);`, `      if (isArray(u)) stamp(u[0]);
      else stamp(u);`],
  ['stamp: the cached snapshot is kept', `    m.v = epoch;
    m.s = undefined;`, `    m.v = epoch;`],
  ['stamp: deep subscribers are not told', `    if (m.f & HAS_DEEP) dirty(peek(m, DEEP)!);
    const u = m.u;`, `    const u = m.u;`],
  ['stamp: no epoch check (always walks up)', `  if (m.v !== epoch) {
    m.v = epoch;`, `  if (true) {
    m.v = epoch;`],
  ['wrote: a new child is not linked to its parent', `    if (typeof old === "object" && old !== null) orphan(old, m);
    adoptValue(v, m);`, `    if (typeof old === "object" && old !== null) orphan(old, m);`],
  ['wrote: a replaced child keeps its parent link', `    if (typeof old === "object" && old !== null) orphan(old, m);
    adoptValue(v, m);`, `    adoptValue(v, m);`],
  ['adopt: a second parent replaces the first', `      else if (isArray(u)) u.push(parent);
      else c.u = [u, parent];`, `      else c.u = parent;`],
  ['adopt: the same parent is recorded once (no multiplicity)', `      if (u === undefined) c.u = parent;
      else if (isArray(u)) u.push(parent);
      else c.u = [u, parent];`, `      if (u === undefined) c.u = parent;
      else if (isArray(u)) u.includes(parent) || u.push(parent);
      else if (u !== parent) c.u = [u, parent];`],
  ['adopt: children of a new child are not linked', `      if (!(c.f & WATCHED)) watchTree(c);
      if (c.f & HAS_COMPUTED) flagUp(parent);`, `      if (c.f & HAS_COMPUTED) flagUp(parent);`],
  ['orphan: removes every link to the parent at once', `    const i = u.indexOf(parent);
    if (i >= 0) u.splice(i, 1);`, `    c.u = u.filter((x) => x !== parent);`],
  ['deep: the epoch does not move when a deep node appears', `    // Stamps written before this node existed must not hide later writes.
    epoch++;`, ``],
  ['deep: the tree is not linked', `    if (!(m.f & WATCHED)) watchTree(m);
    // Stamps`, `    // Stamps`],
  ['snapshotOf: the epoch does not move after a snapshot', `    // These versions are now held by a caller: the next write needs a new epoch.
    epoch++;`, ``],
  ['snapshot: an object being copied is not published first (cycles)', `  // Publish before descending so a cycle resolves to this same object.
  m.s = out;`, ``],
  ['snapshot: holes in arrays are dropped (shorter array)', `  const out: any = arr ? new Array(t.length) : {};
  const keys = arr ? undefined : Object.keys(t);
  const n = arr ? t.length : keys!.length;`, `  const out: any = arr ? [] : {};
  const keys = arr ? Object.keys(t) : Object.keys(t);
  const n = keys!.length;`],
  ['watch: a notification does not clear the flags (no second notification)', `    if (f & MANUAL) {
      e.f = f & ~(DIRTY | PENDING);`, `    if (f & MANUAL) {
      e.f = f;`],
  ['watch: track() keeps dependencies from the previous read', `        activeSub = prevSub;
        runId = prevRun;
        purge(e);`, `        activeSub = prevSub;
        runId = prevRun;`],
  ['snapshot: children are shared with live data (shallow copy)', `        if (c !== undefined) v = snapshot(c);
      } else if (typeof v === "function" && v[BRAND] !== undefined)`, `      } else if (typeof v === "function" && v[BRAND] !== undefined)`],
  ['snapshot: no cache at all (always a new object)', `  if (old !== undefined && (!(f & HAS_COMPUTED) || f & SNAPPING)) return old;
  const t = m.t;`, `  if (old !== undefined && f & SNAPPING) return old;
  const t = m.t;`],
  ['subscribe(target): prev is not updated', `    const before = prev;
    prev = next;`, `    const before = prev;`],
  ['subscribe(target): a callback that reads nothing is not made deep', `      if (e.t === mark) link(deep(m), e);
    }
  });`, `    }
  });`],
  ['batch: delivers at the end of an inner batch', `  } finally {
    if (!--batchDepth) settle();
  }
}

/** Read without subscribing. */`, `  } finally {
    --batchDepth;
    flush();
  }
}

/** Read without subscribing. */`],
  ['batch: an inner batch that throws leaves the depth raised', `    return (b || a)();
  } finally {
    if (!--batchDepth) settle();`, `    const r = (b || a)();
    if (!--batchDepth) settle();
    return r;
  } finally {`],
  // The last two change memory or speed only, not behaviour: they are expected to survive.
  ['(speed only) node: long lists are not converted to a Map', `    if (count > 7) {`, `    if (count > 7 && false) {`],
  ['(memory only) append: no same-run de-duplication', `  if (last !== undefined && last.v === runId && last.s === sub) return;`, ``],
];

mkdirSync(here + 'out/mutants', { recursive: true });
const rows = [];
let n = 0;
for (const [name, find, replace] of M) {
  n++;
  if (only && !new RegExp(only).test(name)) continue;
  const count = src.split(find).length - 1;
  if (count !== 1) { rows.push({ n, name, result: `SKIPPED: pattern occurs ${count} times` }); continue; }
  const file = here + `out/mutants/core.m${n}.ts`;
  writeFileSync(file, src.replace(find, replace));
  const r = spawnSync(process.execPath, [here + 'fuzz-run.mjs', '--core', file, '--seeds', seeds, '--tag', 'm' + n, '--json'], { encoding: 'utf8', timeout: 90_000 });
  let result;
  if (r.error && r.error.code === 'ETIMEDOUT') result = { killed: true, how: 'hang (time limit)' };
  else {
    let j; try { j = JSON.parse(r.stdout.trim().split('\n').pop()); } catch { j = null; }
    if (!j) result = { killed: true, how: 'crash: ' + (r.stderr || r.stdout).trim().split('\n').slice(-3).join(' | ').slice(0, 200) };
    else if (j.ok) result = { killed: false, how: `SURVIVED ${j.runs} runs` };
    else result = { killed: true, how: `after ${j.failure.runsBefore} clean runs: ${j.failure.message.replace(/^fuzz seed=\d+ mode=\w+ step=\d+: /, '')}` };
  }
  rows.push({ n, name, ...result });
  console.error(`${String(n).padStart(2)} ${result.killed ? 'caught  ' : 'SURVIVED'} ${name}  — ${result.how}`);
}
const killed = rows.filter(r => r.killed).length, survived = rows.filter(r => r.killed === false);
console.error(`\n${killed} of ${rows.length} mutants caught; ${survived.length} survived${survived.length ? ': ' + survived.map(r => '#' + r.n).join(', ') : ''}`);
writeFileSync(here + 'out/mutants.json', JSON.stringify(rows, null, 1));
