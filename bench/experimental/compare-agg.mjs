// usage: node compare-agg.mjs out/compare-*.json  → markdown table, median across processes
import { readFileSync } from 'node:fs';
const runs = process.argv.slice(2).map(f => JSON.parse(readFileSync(f, 'utf8').trim().split('\n')[0]));
const med = a => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
const fmt = v => v == null ? '–' : v >= 1e6 ? (v / 1e6).toFixed(2) + ' ms' : v >= 1e4 ? (v / 1e3).toFixed(1) + ' µs' : v >= 1e3 ? (v / 1e3).toFixed(2) + ' µs' : v.toFixed(v < 100 ? 1 : 0) + ' ns';
const main = ['jods 3.4', 'prototype', 'preact', 'deepsignal', 'alien', 'valtio'];
const rows = [], extra = [];
for (const op of Object.keys(runs[0])) {
  const libs = Object.keys(runs[0][op]); const m = {}; for (const l of libs) m[l] = med(runs.map(r => r[op]?.[l]).filter(v => v != null));
  if (libs.some(l => main.includes(l)) && !libs[0].startsWith('proto:')) { rows.push(`| ${op} | ${main.map(l => fmt(m[l])).join(' | ')} | ${m.prototype && m.preact ? (m.prototype / m.preact).toFixed(2) + 'x' : '–'} |`); for (const l of libs) if (!main.includes(l)) extra.push(`| ${op} | ${l} | ${fmt(m[l])} |`); }
  else for (const l of libs) extra.push(`| ${op} | ${l} | ${fmt(m[l])} |`);
}
console.log(`| op | ${main.join(' | ')} | prototype ÷ preact |\n|---|${main.map(() => '--:').join('|')}|--:|\n${rows.join('\n')}\n\n| op | variant | time |\n|---|---|--:|\n${extra.join('\n')}`);
