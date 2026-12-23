// gzip size of the prototype against the equivalent imports from the jods 3.4 build, same pipeline
import { build } from 'esbuild'; import { gzipSync } from 'node:zlib';
const BASE = process.env.JODS_BASE || '/tmp/claude-0/s/136392346579/scratchpad/pbase';
const here = new URL('.', import.meta.url).pathname;
const size = async (code) => { const r = await build({ stdin: { contents: code, resolveDir: here }, bundle: true, format: 'esm', minify: true, write: false, target: 'es2020', logLevel: 'silent' }); const b = r.outputFiles[0].contents; return { min: b.length, gzip: gzipSync(b, { level: 9 }).length }; };
const P = here + 'out/proto.js';
console.log(JSON.stringify({
  'prototype: everything (store, subscribe, computed, batch, json, watch, flushSync, arrays)': await size(`export * from ${JSON.stringify(P)}`),
  'prototype: { store, subscribe }': await size(`export { store, subscribe } from ${JSON.stringify(P)}`),
  'jods 3.4: { store }': await size(`export { store } from ${JSON.stringify(BASE + '/index.js')}`),
  'jods 3.4: { store, json, computed } + batch': await size(`export { store, json, computed } from ${JSON.stringify(BASE + '/index.js')}; export { batch } from ${JSON.stringify(BASE + '/batch.js')}`),
}, null, 1));
