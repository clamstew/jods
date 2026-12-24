// What plain code does on accessors: works, throws, or is silent. node breaks.mjs
import { store, watch } from "./lib.js";
const tick = () => new Promise((d) => setTimeout(d));
const cases = {
  "o.a = 2": (s) => { s.o.a = 2; }, "o.newKey = 1": (s) => { s.o.b = 1; }, "delete o.a": (s) => { delete s.o.a; }, "Object.assign(o, { a, b })": (s) => { Object.assign(s.o, { a: 3, b: 1 }); },
  "list[0] = x": (s) => { s.list[0] = 9; }, "list[list.length] = x": (s) => { s.list[s.list.length] = 9; }, "list[length + 5] = x": (s) => { s.list[s.list.length + 5] = 9; },
  "swap by index": (s) => { const l = s.list, x = l[0]; l[0] = l[1]; l[1] = x; }, "[a, b] = [b, a]": (s) => { const l = s.list; [l[0], l[1]] = [l[1], l[0]]; },
  "list.length = 0": (s) => { s.list.length = 0; }, "delete list[0]": (s) => { delete s.list[0]; }, "push": (s) => { s.list.push(4); }, "splice": (s) => { s.list.splice(0, 1); }, "sort": (s) => { s.list.sort((a, b) => b - a); },
};
for (const [name, fn] of Object.entries(cases)) {
  const first = () => ({ o: { a: 1 }, list: [1, 2, 3] }), s = store(first()), plain = first(); let seen, err = "";
  watch(() => { seen = JSON.stringify(s); });
  fn(plain); try { fn(s); } catch (e) { err = e.message; } await tick();
  console.log(name.padEnd(28), err ? "throws: " + err : seen === JSON.stringify(plain) ? "works" : JSON.stringify(s) === JSON.stringify(plain) ? "SILENT, page is old" : "SILENT, data wrong " + JSON.stringify(s));
}
const a = [1, 2]; const s = store({ a }); console.log("keys", Object.keys(s.a), "isArray", Array.isArray(s.a), "in", 0 in s.a, "forEach", (() => { let n = 0; s.a.forEach(() => n++); return n; })());
try { console.log("structuredClone", JSON.stringify(structuredClone(s).a)); } catch (e) { console.log("structuredClone", e.message); }
