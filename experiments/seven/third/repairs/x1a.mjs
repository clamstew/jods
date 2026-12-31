import { store, flush, json } from "jods"; import { history } from "jods/history"; 
const deep = o => { if (o && typeof o === "object") { Object.values(o).forEach(deep); Object.freeze(o);} return o; };
const tree = deep({ name: "root", children: [{ name: "a", children: [] }] });
const s = store({ tree: null, current: null });
s.tree = tree; s.current = s.tree.children[0]; s.current = tree;
console.log("1 current:", s.current.name, "expected root");
const t = store({ data: null });
t.data = tree; t.data.children[0] = tree; console.log("1b", t.data.children[0].name, "expected root");
// json copy
const u = store({ tree: { name: "root", children: [{ name: "a", children: [] }] }, x: null, y: null });
const j = json(u.tree); u.x = j; u.y = u.x.children[0]; u.y = j; console.log("1c", u.y.name);
// undo
const h = history(t); const v = store({ a: null, b: null }), hv = history(v);
v.a = tree; flush(); v.a.children[0].name = "zz"; flush(); hv.undo(); console.log(JSON.stringify(v)); v.a = tree; flush(); console.log(JSON.stringify(v), hv.length);
