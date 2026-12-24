// Reads a TLC state graph (`-dump dot`) into JS values, and plans walks
// that cover every edge, so a real implementation can be driven through
// every transition the model allows.
import { readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { cfgText, runTlc } from "./tlc.mjs";

// Parser for TLC's value printer: records, functions (:> / @@), sequences,
// sets, strings, integers, booleans.  Functions and records become Maps
// unless every key is a string (then a plain object).
export function parseValue(src) {
  let i = 0;
  const ws = () => { while (/\s/.test(src[i])) i++; };
  const eat = (s) => { ws(); if (!src.startsWith(s, i)) throw new Error(`expected ${s} at ${i}: ${src.slice(i, i + 30)}`); i += s.length; };
  const peek = (s) => { ws(); return src.startsWith(s, i); };
  const fn = (pairs) => pairs.every(([k]) => typeof k === "string") ? Object.fromEntries(pairs) : new Map(pairs.map(([k, v]) => [JSON.stringify(k), v]));
  function list(close) {
    const out = [];
    if (peek(close)) { eat(close); return out; }
    for (;;) { out.push(value()); if (peek(",")) eat(","); else { eat(close); return out; } }
  }
  function atom() {
    ws();
    if (peek("<<")) { eat("<<"); return list(">>"); }
    if (peek("{")) { eat("{"); return { set: list("}") }; }
    if (peek("[")) {
      eat("[");
      const pairs = [];
      for (;;) { ws(); const k = /^\w+/.exec(src.slice(i))[0]; i += k.length; eat("|->"); pairs.push([k, value()]); if (peek(",")) eat(","); else { eat("]"); return fn(pairs); } }
    }
    if (peek("(")) { eat("("); const v = value(); eat(")"); return v; }
    if (src[i] === '"') { const j = src.indexOf('"', i + 1); const s = src.slice(i + 1, j); i = j + 1; return s; }
    const m = /^-?\w+/.exec(src.slice(i));
    if (!m) throw new Error(`cannot parse at ${i}: ${src.slice(i, i + 30)}`);
    i += m[0].length;
    return m[0] === "TRUE" ? true : m[0] === "FALSE" ? false : /^-?\d+$/.test(m[0]) ? Number(m[0]) : m[0];
  }
  function value() {
    let v = atom();
    if (peek(":>")) {
      const pairs = [];
      for (;;) { eat(":>"); pairs.push([v, atom()]); if (peek("@@")) { eat("@@"); v = atom(); } else break; }
      return fn(pairs);
    }
    return v;
  }
  const v = value(); ws();
  if (i !== src.length) throw new Error(`trailing input at ${i}: ${src.slice(i, i + 30)}`);
  return v;
}

export function parseState(label) {
  const st = {};
  for (const part of label.split(/\n?\/\\ /).filter(Boolean)) {
    const eq = part.indexOf(" = ");
    st[part.slice(0, eq)] = parseValue(part.slice(eq + 3));
  }
  return st;
}

// Model-checks `module` with `constants` and returns its whole state graph.
export function stateGraph(module, constants, spec = "Spec") {
  const r = runTlc({ module, cfg: cfgText({ constants, spec }), args: ["-dump", "dot", "graph.dot"], keep: true });
  if (!r.ok) { rmSync(r.dir, { recursive: true, force: true }); throw new Error(`TLC failed on ${module}:\n${r.out.slice(-2000)}`); }
  const text = readFileSync(path.join(r.dir, "graph.dot"), "utf8");
  rmSync(r.dir, { recursive: true, force: true });
  const nodes = new Map(), edges = new Map();
  let init = null;
  for (const line of text.split("\n")) {
    let m;
    if ((m = /^(-?\d+) \[label="((?:[^"\\]|\\.)*)"/.exec(line))) {
      const label = m[2].replace(/\\n/g, "\n").replace(/\\"/g, '"').replace(/\\\\/g, "\\");
      nodes.set(m[1], parseState(label));
      if (line.includes("style = filled") && init === null) init = m[1];
      if (!edges.has(m[1])) edges.set(m[1], []);
    } else if ((m = /^(-?\d+) -> (-?\d+) /.exec(line))) {
      if (m[1] === m[2]) continue; // stuttering
      if (!edges.has(m[1])) edges.set(m[1], []);
      if (!edges.get(m[1]).includes(m[2])) edges.get(m[1]).push(m[2]);
    }
  }
  return { nodes, edges, init, seconds: r.seconds };
}

// Walks from the initial state that together take every edge at least once.
// Each walk is a list of node ids (without the initial node): the shortest
// path to a node that still has an untaken edge, then untaken edges for as
// long as there are any.  Deepest nodes go first, so their paths cover the
// edges of the shallower ones.
export function edgeCover({ edges, init }) {
  const left = new Map([...edges].map(([n, out]) => [n, new Set(out)]));
  const parent = new Map([[init, null]]);
  const order = [init];
  for (let k = 0; k < order.length; k++)
    for (const m of edges.get(order[k])) if (!parent.has(m)) { parent.set(m, order[k]); order.push(m); }
  const walks = [];
  for (let k = order.length - 1; k >= 0; k--) {
    const start = order[k];
    while (left.get(start).size) {
      const walk = [];
      for (let n = start; n !== init; n = parent.get(n)) { walk.unshift(n); left.get(parent.get(n)).delete(n); }
      let at = start;
      for (;;) {
        const next = left.get(at).values().next().value;
        if (next === undefined) break;
        left.get(at).delete(next);
        walk.push(next);
        at = next;
      }
      walks.push(walk);
    }
  }
  return walks;
}

const sortKeys = (o) => Array.isArray(o) ? o.map(sortKeys) : o && typeof o === "object" ? Object.fromEntries(Object.keys(o).sort().map((k) => [k, sortKeys(o[k])])) : o;
export const canon = (o) => JSON.stringify(sortKeys(o));

// Drives an implementation through every transition of the model's state
// graph.  `makeWorld(constants)` returns { step(act), view() } (either may
// be async); `modelView(state)` projects a model state onto what view()
// reports.  Returns { divergence: null | string, states, edges, walks, steps }.
export async function replay({ module, constants, makeWorld, modelView }) {
  const g = stateGraph(module, constants);
  const walks = edgeCover(g);
  let steps = 0, edges = 0;
  for (const out of g.edges.values()) edges += out.length;
  const stats = () => ({ states: g.nodes.size, edges, walks: walks.length, steps });
  for (const walk of walks) {
    const w = await makeWorld(constants);
    const got0 = canon(await w.view()), want0 = canon(modelView(g.nodes.get(g.init), constants));
    if (got0 !== want0) return { divergence: `in the initial state\n  model ${want0}\n  code  ${got0}`, ...stats() };
    const acts = [];
    for (const id of walk) {
      const st = g.nodes.get(id);
      acts.push(st.act.join(":"));
      try { await w.step(st.act); } catch (e) { return { divergence: `after ${acts.join(" ")}\n  the code cannot take the step: ${e.message}`, ...stats() }; }
      steps++;
      const got = canon(await w.view()), want = canon(modelView(st, constants));
      if (got !== want) return { divergence: `after ${acts.join(" ")}\n  model ${want}\n  code  ${got}`, ...stats() };
    }
  }
  return { divergence: null, ...stats() };
}

// Runs the configurations that must conform and, with --self-test, the
// deliberately wrong ones that must be caught.  Exits 1 on any surprise.
export async function conformance(name, { module, makeWorld, modelView, configs, wrong }) {
  let failed = false;
  const t0 = Date.now();
  // `real` sets something in the build that the model does not know about
  for (const [label, constants, real] of configs) {
    const t = Date.now();
    const r = await replay({ module, constants, makeWorld: (c) => makeWorld({ ...c, ...real }), modelView });
    console.log(`${r.divergence ? "DIVERGED" : "ok      "} ${label.padEnd(18)} ${r.states} states, ${r.edges} transitions, ${r.steps} JS steps, ${((Date.now() - t) / 1000).toFixed(1)} s`);
    if (!r.edges) { failed = true; console.log("  the model has no transitions, so nothing was compared"); }
    if (r.divergence) { failed = true; console.log("  " + r.divergence.split("\n").join("\n  ")); }
  }
  if (process.argv.includes("--self-test")) {
    for (const [label, constants] of wrong) {
      const r = await replay({ module, constants, makeWorld, modelView });
      console.log(`${r.divergence ? "caught  " : "MISSED  "} wrong model: ${label} (after ${r.steps} JS steps)`);
      if (!r.divergence) failed = true;
      else console.log("  " + r.divergence.split("\n").join("\n  "));
    }
  }
  console.log(`${name}: ${failed ? "FAILED" : "passed"} in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(failed ? 1 : 0);
}
