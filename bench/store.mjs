// One library in its own process, started by run.mjs: node bench/store.mjs <library>
// Prints the operations per second for each test as JSON.
import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { join } from "node:path";
import { folder, median } from "./packages.mjs";

const library = process.argv[2];
// Node finds packages from the place of a file, so this small file stands next to them.
const door = join(folder, "load.mjs");
writeFileSync(door, "export default (name) => import(name);");
const { default: load } = await import(pathToFileURL(door));

const nothing = () => {};
const start = () => ({
  id: "bench-store",
  count: 0,
  label: "initial",
  flags: { active: true, dirty: false, archived: false },
  profile: {
    name: "Ada Lovelace",
    email: "ada@example.com",
    prefs: { theme: "light", locale: "en-US", nested: { depth: 3, path: ["root", "profile", "prefs"], meta: { version: 1, tags: ["a", "b", "c"] } } },
  },
  items: Array.from({ length: 50 }, (_, i) => ({ id: i, value: `item-${i}`, score: i * 1.5 })),
});
/** The change of a deep value, for libraries that replace objects. */
const deeper = (state, version) => ({
  profile: {
    ...state.profile,
    prefs: { ...state.profile.prefs, nested: { ...state.profile.prefs.nested, meta: { ...state.profile.prefs.nested.meta, version } } },
  },
});

const libraries = {
  async jods(name) {
    const { store, json, computed } = await load(name);
    const { batch } = await load(`${name}/batch`);
    const made = (subscribers, state = start()) => {
      const s = store(state);
      for (let i = 0; i < subscribers; i++) s.subscribe(nothing);
      return s;
    };
    const [a, b, c, d, e] = [made(1), made(1), made(1), made(0), made(100)];
    const derived = (subscribers) => {
      const s = store({ count: 1 });
      s.double = computed(() => s.count * 2);
      for (let i = 0; i < subscribers; i++) s.subscribe(nothing);
      return s;
    };
    const f = derived(0);
    const value = typeof f.double === "function" ? (s) => s.double() : (s) => s.double;
    return {
      create: () => store(start()),
      write: (n) => (a.count = n),
      deep: (n) => (b.profile.prefs.nested.meta.version = n),
      batch: (n) => batch(c, () => { for (let i = 0; i < 1000; i++) c.count = n * 1000 + i; }),
      copy: (n) => { d.count = n; return json(d); },
      computed: (n) => { f.count = n; return value(f); },
      many: (n) => (e.count = n),
    };
  },
  async valtio() {
    const { proxy, subscribe, snapshot } = await load("valtio/vanilla");
    const { computed } = await load("valtio-reactive");
    const made = (subscribers) => {
      const s = proxy(start());
      for (let i = 0; i < subscribers; i++) subscribe(s, nothing, true);
      return s;
    };
    const [a, b, d, e] = [made(1), made(1), made(0), made(100)];
    const c = proxy(start());
    subscribe(c, nothing); // tells once, after all writes
    const f = proxy({ count: 1 });
    const g = computed({ double: () => f.count * 2 });
    return {
      create: () => proxy(start()),
      write: (n) => (a.count = n),
      deep: (n) => (b.profile.prefs.nested.meta.version = n),
      batch: (n) => { for (let i = 0; i < 1000; i++) c.count = n * 1000 + i; },
      copy: (n) => { d.count = n; return snapshot(d); },
      computed: (n) => { f.count = n; return g.double; },
      many: (n) => (e.count = n),
    };
  },
  async zustand() {
    const { createStore } = await load("zustand/vanilla");
    const made = (subscribers) => {
      const s = createStore(start);
      for (let i = 0; i < subscribers; i++) s.subscribe(nothing);
      return s;
    };
    const [a, b, c, d, e] = [made(1), made(1), made(1), made(0), made(100)];
    return {
      create: () => createStore(start),
      write: (n) => a.setState({ count: n }),
      deep: (n) => b.setState(deeper(b.getState(), n)),
      // It has no batch: it tells its subscriber 1,000 times.
      batch: (n) => { for (let i = 0; i < 1000; i++) c.setState({ count: n * 1000 + i }); },
      copy: (n) => { d.setState({ count: n }); return structuredClone(d.getState()); },
      many: (n) => e.setState({ count: n }),
    };
  },
  async signals() {
    const { signal, computed, batch } = await load("@preact/signals-core");
    const made = (subscribers) => {
      const s = signal(start());
      for (let i = 0; i < subscribers; i++) s.subscribe(nothing);
      return s;
    };
    const [a, b, c, d, e] = [made(1), made(1), made(1), made(0), made(100)];
    const f = signal(1);
    const g = computed(() => f.value * 2);
    return {
      create: () => signal(start()),
      write: (n) => (a.value = { ...a.peek(), count: n }),
      deep: (n) => (b.value = { ...b.peek(), ...deeper(b.peek(), n) }),
      batch: (n) => batch(() => { for (let i = 0; i < 1000; i++) c.value = { ...c.peek(), count: n * 1000 + i }; }),
      copy: (n) => { d.value = { ...d.peek(), count: n }; return structuredClone(d.peek()); },
      computed: (n) => { f.value = n; return g.value; },
      many: (n) => (e.value = { ...e.peek(), count: n }),
    };
  },
};

let sink;
let n = 1;
/** Runs for about `ms`, and returns the operations per second. */
function measure(test, ms) {
  let count = 1;
  for (;;) {
    const from = performance.now();
    for (let i = 0; i < count; i++) sink = test(++n);
    const took = performance.now() - from;
    if (took >= ms) return (count / took) * 1000;
    count = Math.ceil(count * Math.min(10, Math.max(1.5, (ms * 1.2) / Math.max(took, 0.01))));
  }
}

const kind = library.startsWith("jods") ? "jods" : library;
const tests = await libraries[kind](library);
const result = {};
for (const [name, test] of Object.entries(tests)) {
  measure(test, 60); // warm up
  await new Promise((done) => setTimeout(done, 5));
  result[name] = median([measure(test, 60), measure(test, 60), measure(test, 60)]);
}
if (sink === "never") console.log(sink);
console.log(JSON.stringify(result));
