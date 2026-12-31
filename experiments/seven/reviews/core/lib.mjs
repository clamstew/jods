// loads jods 7 (my copy) or 6.2.3: V=6 node x.mjs, DEV=1 for the development build
import { pathToFileURL } from "node:url";
export const six = process.env.V === "6";
const root = six ? "/tmp/claude-0/s/136392346579/scratchpad/seven/n623/package" : (process.env.ROOT || "/tmp/claude-0/s/136392346579/scratchpad/seven/r1");
const d = pathToFileURL(root + "/dist/");
export const jods = await import(d + (process.env.DEV ? "index.dev.js" : "index.js"));
export const { store, json, computed, onUpdate, flush = () => {}, isComputed } = jods;
export const { history } = await import(d + "history.js");
export const { batch, beginBatch, commitBatch, isBatchActive } = await import(d + "batch.js");
export const { diff } = await import(d + "diff.js");
export const { i18n } = await import(d + "i18n.js");
export const turn = () => new Promise((r) => setTimeout(r));
