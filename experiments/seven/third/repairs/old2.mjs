const base = process.argv[2];
const { store } = await import(base + "/dist/index.js"); const { history } = await import(base + "/dist/history.js");
const tick = () => new Promise(r => setTimeout(r, 5));
const s = store({ draft: null, rows: [{ id: 1, text: "old" }] }), h = history(s);
s.draft = { ...s.rows[0], text: "new" }; await tick();
const { batch } = await import(base + "/dist/batch.js").catch(() => ({}));
const run = () => { Object.assign(s.rows[0], s.draft); s.draft = s.rows[0]; };
batch ? batch(s, run) : run(); await tick();
(h.undo || h.back).call(h); await tick(); console.log(JSON.stringify(s), "canUndo", h.canUndo ?? h.canGoBack);
