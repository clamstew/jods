// Is a key of denyList that is in the storage already loaded into the store? node deny.mjs <dist folder>
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
const d = pathToFileURL(resolve(process.argv[2])).href;
const { store } = await import(d + "/index.js");
const { persist } = await import(d + "/persist.js");
const memory = (text) => {
  const m = new Map([["s", text]]);
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k), m };
};
const plain = memory(JSON.stringify({ name: "old", token: "from storage" }));
const seen = {};
for (const shape of ["plain", "written by persist"]) {
  let storage = plain;
  if (shape !== "plain") {
    storage = memory("");
    storage.m.delete("s");
    const first = store({ name: "old", token: "from storage" });
    const stop = persist(storage, first, { key: "s" });
    first.name = "older";
    await new Promise((r) => setTimeout(r, 400));
    (typeof stop === "function" ? stop : stop?.stop ?? (() => {}))();
  }
  const s = store({ name: "", token: "" });
  try {
    persist(storage, s, { key: "s", sensitiveKeys: ["token"] });
  } catch (error) {
    console.log(shape, "ERROR", error.message);
  }
  await new Promise((r) => setTimeout(r, 400));
  console.log(shape + ":", "in storage before/after", storage.m.get("s"), "| store:", JSON.stringify({ name: s.name, token: s.token }));
}
