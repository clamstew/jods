// Build the prototype core for benchmarks (readable ESM) and measure its minified gzip size.
// usage: node build.mjs   → out/proto.js, out/proto.min.js, prints sizes
import { build } from 'esbuild';
import { gzipSync, brotliCompressSync } from 'node:zlib';
import { readFileSync, mkdirSync } from 'node:fs';
const here = new URL('.', import.meta.url).pathname;
const entry = here + '../../src/experimental/core.ts';
mkdirSync(here + 'out', { recursive: true });
await build({ entryPoints: [entry], outfile: here + 'out/proto.js', bundle: true, format: 'esm', target: 'es2020', logLevel: 'warning' });
await build({ entryPoints: [entry], outfile: here + 'out/proto.min.js', bundle: true, format: 'esm', target: 'es2020', minify: true, logLevel: 'warning' });
const min = readFileSync(here + 'out/proto.min.js');
console.log(JSON.stringify({ minified: min.length, gzip: gzipSync(min, { level: 9 }).length, brotli: brotliCompressSync(min).length }));
