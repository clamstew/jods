import { createRequire } from "node:module";
export const D = process.env.DIST ? process.env.DIST : process.env.OLD ? "/tmp/claude-0/s/136392346579/scratchpad/seven/n624/package/dist/" : "/tmp/claude-0/s/136392346579/scratchpad/seven/night20/u3/dist/";
export const J = await import(D + (process.env.DEV ? "index.dev.js" : "index.js"));
export const H = await import(D + "history.js");
export const B = await import(D + "batch.js");
export const { store, computed, onUpdate, flush, json } = J;
export const { history } = H;
export const { batch } = B;
export function rng(seed) { let a = seed >>> 0; const f = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
 f.i = (n) => Math.floor(f() * n); f.pick = (l) => l[f.i(l.length)]; return f; }
