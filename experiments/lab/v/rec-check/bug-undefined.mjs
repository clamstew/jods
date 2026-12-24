// A bug in jods/sync: a NEW key set to `undefined` arrives as `{}` on the other side.
// diff() makes { __added: undefined }, JSON turns that into {}, and patch() makes an object of it.
import { load } from "../../records-kit.mjs";
const { store, json, sync } = await load(`export { store, json } from "jods"; export { sync } from "jods/sync";`);
const a = store({ title: "x" }), b = store({ title: "x" }), there = { send() {}, onmessage: null };
sync({ send: (data) => there.onmessage({ data }), onmessage: null }, a, { throttleMs: 0 });
sync(there, b, { throttleMs: 0 });
a.error = undefined;
await new Promise((d) => setTimeout(d, 10));
console.log("here:", json(a), a.error, "| there:", json(b), "| if (b.error) is", !!b.error);
