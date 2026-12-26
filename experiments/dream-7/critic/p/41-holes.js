// An array with holes and a longer length, with undo and json
import { json, store } from "jods";
import { history } from "jods/history";
const s = store({ list: [1] }), h = history(s);
s.list.length = 4; await Promise.resolve();
console.log("json:", JSON.stringify(json(s)), "length", json(s).list.length, "can undo:", h.canUndo);
