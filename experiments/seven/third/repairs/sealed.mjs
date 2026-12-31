const base = process.argv[2];
const { store } = await import(base + "/dist/index.js"); const { history } = await import(base + "/dist/history.js");
const tick = () => new Promise(r => setTimeout(r, 5));
const s = store({ user: null, n: 0 }); s.user = Object.seal({ name: "Ann", age: 1 }); const h = history(s); await tick();
s.user.name = "Eva"; await tick();
try { (h.undo || h.back).call(h); } catch (e) { console.log("undo threw:", e.message); } await tick();
console.log(JSON.stringify(s)); s.n = 1; await tick(); console.log("canUndo after s.n = 1:", h.canUndo); try { h.undo(); } catch (e) { console.log(e.message) } await tick(); console.log(JSON.stringify(s));
