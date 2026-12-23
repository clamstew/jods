// Run the randomised model check outside vitest, on the real core or on a mutated copy.
// usage: node fuzz-run.mjs [--core path/to/core.ts] [--seeds N] [--steps N] [--from N] [--json]
import { build } from 'esbuild';
import { mkdirSync, writeFileSync } from 'node:fs';
const here = new URL('.', import.meta.url).pathname;
const arg = (name, dflt) => { const i = process.argv.indexOf('--' + name); return i < 0 ? dflt : process.argv[i + 1]; };
const core = arg('core', here + '../../src/experimental/core.ts');
const seeds = +arg('seeds', 300), steps = +arg('steps', 250), from = +arg('from', 1);
const tag = arg('tag', 'main');
mkdirSync(here + 'out/fuzz', { recursive: true });
const entry = here + `out/fuzz/entry-${tag}.ts`;
writeFileSync(entry, `import * as api from ${JSON.stringify(core)};\nimport { runFuzz } from ${JSON.stringify(here + '../../src/__tests__/experimental/fuzz-model.ts')};\nexport { api, runFuzz };\n`);
const outfile = here + `out/fuzz/bundle-${tag}.mjs`;
await build({ entryPoints: [entry], outfile, bundle: true, format: 'esm', target: 'es2022', logLevel: 'error' });
const { api, runFuzz } = await import(outfile + '?' + Date.now());
const total = {};
const configs = [['sync', true], ['auto', true], ['sync', false]];
let failure = null, ran = 0;
const t0 = Date.now();
outer: for (let i = 0; i < seeds; i++) {
  for (const [mode, computeds] of configs) {
    const seed = from + i + (mode === 'auto' ? 100000 : 0) + (computeds ? 0 : 200000);
    try {
      const s = runFuzz(api, { seed, steps, mode, computeds });
      for (const k in s) total[k] = (total[k] || 0) + s[k];
      ran++;
    } catch (e) { failure = { seed, mode, computeds, runsBefore: ran, message: String(e && e.message || e).split('\n')[0].slice(0, 300) }; break outer; }
  }
}
const result = { ok: !failure, runs: ran, ms: Date.now() - t0, failure, total };
if (process.argv.includes('--json')) console.log(JSON.stringify(result));
else { console.log(failure ? 'FAILED ' + JSON.stringify(failure) : `ok: ${ran} runs in ${result.ms} ms`); console.log(total); }
process.exit(failure ? 1 : 0);
