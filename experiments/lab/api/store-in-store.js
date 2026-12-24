// Smallest form: a store inside a store, changed through its own name.
import { store, JodsElement, define } from "lib"; import { onUpdate } from "jods";
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
window.result = (async () => { const out = {}; let n = 0;
  const run = async (name, first, late, steps) => { const box = store({ a: 0, b: 0 }), s = store({ box: first ? box : null }), log = [], tag = "x-t" + n++, sub = [];
    define(tag, class extends JodsElement { render() { const v = s.box ? s.box.a + "/" + s.box.b : "-"; log.push(v); return document.createTextNode(v); } });
    const el = document.createElement(tag); document.body.append(el); s.subscribe((v) => { sub.push(s.box ? s.box.a + "/" + s.box.b : "-"); }); if (!first) { s.box = box; await wait(5); }
    for (const k of steps) { box[k]++; await wait(5); } out[name] = { page: log.join(" "), subscribe: sub.join(" "), really: box.a + "/" + box.b }; };
  await run("in from the start, a then a", 1, 0, ["a", "a"]); await run("in from the start, a then b", 1, 0, ["a", "b"]); await run("put in later, a then a", 0, 0, ["a", "a"]); await run("put in later, a then b", 0, 0, ["a", "b"]);
  return out; })();
