// A tree with a link to the parent. json() or saving
import { json, store } from "jods";
const root = { name: "root", children: [], parent: null };
root.children.push({ name: "kid", children: [], parent: root });
const s = store({ tree: root });
s.tree.children[0].name = "kid 2";
try { const copy = json(s); console.log("json:", copy.tree.children[0].parent.name); } catch (e) { console.log("BROKEN:", e.message); }
