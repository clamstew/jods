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
// Each walk is a list of node ids (without the initial node).
export function edgeCover({ edges, init }) {
  const left = new Map([...edges].map(([n, out]) => [n, new Set(out)]));
  let remaining = 0;
  for (const s of left.values()) remaining += s.size;
  const walks = [];
  while (remaining > 0) {
    const walk = [];
    let at = init;
    for (;;) {
      let next = [...left.get(at)][0];
      if (next !== undefined) { left.get(at).delete(next); remaining--; walk.push(next); at = next; continue; }
      // nearest node that still has an untaken edge
      const prev = new Map([[at, null]]);
      const queue = [at];
      let goal = null;
      while (queue.length && goal === null) {
        const n = queue.shift();
        for (const m of edges.get(n)) {
          if (prev.has(m)) continue;
          prev.set(m, n);
          if (left.get(m).size) { goal = m; break; }
          queue.push(m);
        }
      }
      if (goal === null) break;
      const hop = [];
      for (let n = goal; n !== at; n = prev.get(n)) hop.unshift(n);
      walk.push(...hop);
      at = goal;
    }
    if (!walk.length) throw new Error("edge cover made no progress");
    walks.push(walk);
  }
  return walks;
}
