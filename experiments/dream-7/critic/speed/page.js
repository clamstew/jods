// Runs in the page. Both libraries are here at once, as window.L[0] (prototype) and window.L[1] (jods 5)
const mid = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
const task = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });
const time = async (fn) => { const t = performance.now(); fn(); await task(); return performance.now() - t; };
let tag = 0;
const cases = {
  async keys5000(L) { // one object with 5,000 keys, 5,000 elements read one key each, one key changes
    const s = L.store({ all: Object.fromEntries(Array.from({ length: 5000 }, (_, i) => ["k" + i, i])) }), name = "x-k" + ++tag; let draws = 0;
    class E extends L.JodsElement { render() { draws++; return L.html`<b>${s.all[this.dataset.k]}</b>`; } } E.define(name);
    const first = await time(() => { app.innerHTML = Array.from({ length: 5000 }, (_, i) => `<${name} data-k="k${i}"></${name}>`).join(""); });
    const one = []; draws = 0; for (let i = 0; i < 5; i++) one.push(await time(() => { s.all.k77++; }));
    const out = { "first draw": first, "one key changes": mid(one), "elements drawn per change": draws / 5 }; app.textContent = ""; await task(); return out;
  },
  async settings1000(L) { // 1,000 elements read settings.theme. Another key of the same object changes, then the theme
    const s = L.store({ theme: "light", size: 1 }), name = "x-s" + ++tag; let draws = 0;
    class E extends L.JodsElement { render() { draws++; return L.html`<b class=${s.theme}>row</b>`; } } E.define(name);
    app.innerHTML = `<${name}></${name}>`.repeat(1000); await task();
    const other = [], own = []; draws = 0; for (let i = 0; i < 5; i++) other.push(await time(() => { s.size++; })); const d = draws / 5;
    for (let i = 0; i < 5; i++) own.push(await time(() => { s.theme = "t" + i; }));
    app.textContent = ""; await task(); return { "another key changes": mid(other), "elements drawn for that": d, "the theme changes": mid(own) };
  },
  async chain(L) { // 1,000 computed values, each reads the one before and a value of its own store
    const cells = Array.from({ length: 1000 }, () => L.store({ v: 1 })), c = []; for (let i = 0; i < 1000; i++) c.push(L.computed(() => (i ? c[i - 1]() : 0) + cells[i].v));
    const first = await time(() => { for (const x of c) x(); }), a = [], b = [];
    for (let i = 0; i < 5; i++) a.push(await time(() => { cells[0].v++; c[999](); })); for (let i = 0; i < 5; i++) b.push(await time(() => { cells[999].v++; for (const x of c) x(); }));
    return { "first": first, "the first cell changes": mid(a), "the last cell changes, read all": mid(b) };
  },
  async sorted(L) { // a computed value sorts 10,000 rows. A search text in the same store is typed
    const s = L.store({ rows: Array.from({ length: 10000 }, (_, i) => ({ id: i, name: "n" + ((i * 7919) % 10000) })), draft: "" }); let runs = 0;
    const sorted = L.computed(() => (runs++, [...s.rows].sort((a, b) => (a.name < b.name ? -1 : 1)).length)); sorted(); runs = 0;
    const t = []; for (let i = 0; i < 5; i++) t.push(await time(() => { s.draft += "a"; sorted(); })); return { "one letter": mid(t), "sorted again, of 5 letters": runs };
  },
  async loop(L) { // 10,000 writes in one loop, 1,000 rows, undo and saving on
    const t = []; for (let r = 0; r < 5; r++) { localStorage.clear(); const s = L.store({ rows: Array.from({ length: 1000 }, (_, i) => ({ id: i, n: 0 })) }), stop = L.persist(s, "loop"), h = L.history(s); await task();
      const a = await time(() => { for (let i = 0; i < 10000; i++) s.rows[i % 1000].n++; }), b = await time(stop); h.destroy(); t.push(a + b); } return { "loop and save": mid(t) };
  },
  async loopBatch(L) { // the same loop inside of batch(), as docs/docs/batch.md says
    const t = []; for (let r = 0; r < 5; r++) { localStorage.clear(); const s = L.store({ rows: Array.from({ length: 1000 }, (_, i) => ({ id: i, n: 0 })) }), stop = L.persist(s, "loop"), h = L.history(s); await task();
      const a = await time(() => { L.batch(s, () => { for (let i = 0; i < 10000; i++) s.rows[i % 1000].n++; }); }), b = await time(stop); h.destroy(); t.push(a + b); } return { "loop and save": mid(t) };
  },
  async medium(L) { // 2,000 rows (240 kB saved), undo and saving on. 20 letters, one every 30 ms: how long is the page busy in all?
    localStorage.clear(); const s = L.store({ note: "", rows: Array.from({ length: 2000 }, (_, i) => ({ id: i, text: "This is the text of row number " + i + ", as someone could have written it.", done: false })) }), stop = L.persist(s, "m"), h = L.history(s); await task();
    let all = 0; const t = []; for (let i = 0; i < 20; i++) { const x = await time(() => { s.note += "a"; void h.canUndo; void h.canRedo; }); t.push(x); all += x; await new Promise((r) => setTimeout(r, 30)); } all += await time(stop); h.destroy(); localStorage.clear();
    return { "one letter": mid(t), "20 letters and the last save": all };
  },
  async loopSlow(L) { // the same, but each write is in a promise of its own (answers that come in one by one). 300 writes
    const t = []; for (let r = 0; r < 5; r++) { localStorage.clear(); const s = L.store({ rows: Array.from({ length: 1000 }, (_, i) => ({ id: i, n: 0 })) }), stop = L.persist(s, "loop"), h = L.history(s); await task();
      const at = performance.now(); for (let i = 0; i < 300; i++) { s.rows[i].n++; await 0; await 0; await 0; } stop(); t.push(performance.now() - at); h.destroy(); } return { "300 writes, one by one": mid(t) };
  },
  async big(L) { // about 4.7 MB saved, undo and saving on, an Undo button is on the page. One letter is typed
    localStorage.clear(); const s = L.store({ note: "", rows: Array.from({ length: 40000 }, (_, i) => ({ id: i, text: "This is the text of row number " + i + ", as someone could have written it.", done: false })) }), name = "x-b" + ++tag;
    let stop, h; const load = await time(() => { stop = L.persist(s, "big", { onError: (e) => (window.bad = String(e)) }); h = L.history(s); });
    class E extends L.JodsElement { render() { return L.html`<input .value=${s.note} /><button ?disabled=${!h.canUndo}>Undo</button><button ?disabled=${!h.canRedo}>Redo</button>`; } } E.define(name);
    app.innerHTML = `<${name}></${name}>`; await task(); s.note = "x"; await task();
    const t = []; for (let i = 0; i < 5; i++) { t.push(await time(() => { s.note += "a"; })); } const save = await time(() => { dispatchEvent(new Event("pagehide")); });
    const size = (localStorage.big?.length ?? 0) / 1e6; const rows = await time(() => { s.rows[20000].done = true; }); const undo = await time(h.undo); h.destroy(); app.textContent = ""; stop(); localStorage.clear(); await task();
    return { "start (load and undo)": load, "one letter blocks the page": mid(t), "the later save": save, "check one row": rows, "undo that": undo, "saved MB": size };
  },
  async create(L) { const t = []; for (let r = 0; r < 5; r++) { const rows = Array.from({ length: 50000 }, (_, i) => ({ id: i, a: "a" + i, tags: [i] })); t.push(await time(() => { L.store({ rows }); })); } return { "store with 50,000 rows": mid(t) }; },
};
window.run = async (names) => { const out = {}; for (const n of names) { out[n] = [[], []]; const rounds = n === "big" ? 1 : 1; for (let r = 0; r < rounds; r++) for (const i of window.order) { out[n][i].push(await cases[n](window.L[i])); await task(); } } return out; };
