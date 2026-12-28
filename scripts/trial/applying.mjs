// node scripts/trial/applying.mjs [package folders]: a guard as people write it for changes from a server
import { resolve } from "node:path";
for (const d of (process.argv[2] ? process.argv.slice(2) : ["."]).map((x) => resolve(x))) {
  const { store, onUpdate } = await import(d + "/dist/index.js");
  for (const start of [[], [{ title: "first" }]]) {
    const state = store({ items: start.map((x) => ({ ...x })) }), sent = []; let applying = false;
    onUpdate(state, () => { if (applying) return; sent.push(state.items.map((i) => i.title).join()); });
    applying = true; state.items.push({ title: "from the server" }); await null; await null; applying = false;
    state.items.at(-1).title = "edited here"; await null; await null;
    console.log(d.split("/").slice(-2).join("/").padEnd(22), start.length ? "one item before:" : "empty before:   ", sent.at(-1) === state.items.map((i) => i.title).join() ? "sent" : "NOT SENT", JSON.stringify(sent));
  }
}
