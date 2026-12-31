import { store, computed, flush, json } from "jods";
import { history } from "jods/history";
import { JodsElement } from "jods/element";
import { html as H } from "jods/html";
import { html as Y, render as RY } from "jods/html/hydrate";
let n = 1; const pick = (m) => (n = (n * 48271) % 2147483647) % m, one = (l) => l[pick(l.length)];
const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const errors = []; console.error = (...a) => errors.push(a.map((x) => x?.stack ?? String(x)).join(" ").slice(0, 500));
const warns = []; console.warn = (...a) => warns.push(a.join(" "));
let ids = 0; const row = () => ({ id: "r" + ++ids, t: one(["Milk", "", "a b", "x<y", "7"]), done: !pick(2), tags: Array.from({ length: pick(3) }, () => one(["p", "q", "z"]) + pick(9)) });
/** All components of one program, for one prefix and one html */
function make(P, html, s, conf, seen) {
  const cache = new Map(), t = (str, ...v) => { const key = str.join("\0"); let l = cache.get(key); if (!l) { l = str.map((x) => x.replaceAll("X-", P)); l.raw = l; cache.set(key, l); } return html(l, ...v); };
  const w = conf.ws, C = {};
  C.tag = class extends JodsElement { static props = { tag: "" }; static shadow = conf.sh.tag; render({ tag }) { return t`<i>${tag}</i>`; } };
  C.row = class extends JodsElement {
    static props = { row: null, n: 0 }; static shadow = conf.sh.row;
    render({ row, n }) {
      return conf.row === 0 ? t`<b>${row?.t}</b> <input .value=${row?.t ?? ""} @input=${(e) => (row.t = e.target.value)}>${w}<em>${row?.tags.join(", ")}</em>`
        : conf.row === 1 ? t`<input type="checkbox" .checked=${!!row?.done} @change=${() => (row.done = !row.done)}>${n}: ${row?.t}${row?.tags.map((x) => t`<X-tag tag=${x}></X-tag>`)}`
        : conf.row === 2 ? t`<ul>${row?.tags.map((x, i) => t`<li key=${x + i}><X-tag .tag=${x}></X-tag></li>`)}</ul><button ?disabled=${row?.done} @click=${() => row.tags.push("n")}>${s.title}</button>`
        : (row?.done ? t`<s>${row.t}</s>` : t`<u title=${row?.t}>${row?.t}</u>`);
    }
  };
  C.box = class extends JodsElement { static props = { head: "", open: false }; static shadow = true; render({ head, open }) { return t`<h2 part="h">${head}</h2>${w}<slot></slot>${open ? t`<slot name="more"></slot><i>${s.n}</i>` : null}`; } };
  C.count = class extends JodsElement { static shadow = conf.sh.count; render() { return t`<button @click=${() => s.n++}>${s.n}</button><span> of ${s.left}</span>`; } };
  C.app = class extends JodsElement {
    static shadow = conf.sh.app;
    render() {
      const rows = s.rows.map((r, i) => conf.list === 0 ? t`<X-row key=${r.id} .row=${r} n=${i}></X-row>` : conf.list === 1 ? t`<tr key=${r.id}><td>${i}</td>${w}<td><X-row .row=${r} .n=${i}></X-row></td></tr>` : conf.list === 2 ? t`<div><X-row .row=${r}></X-row></div>` : t`<X-box key=${r.id} head=${r.t} ?open=${r.done}><X-row .row=${r}></X-row><p slot="more">${r.tags.length}</p></X-box>`);
      const list = conf.list === 1 ? t`<table>${w}<tbody>${rows}</tbody>${w}</table>` : t`<section>${w}${rows}${w}</section>`;
      return conf.app === 0 ? t`<h1>${s.title}</h1>${w}${list}<X-count></X-count>` : conf.app === 1 ? t`<X-box .head=${s.title} open=${s.n % 2 === 1}>${w}${list}${w}<b slot="more">${s.left}</b></X-box>${w}${s.n > 2 ? t`<X-count></X-count>` : null}`
        : conf.app === 2 ? t`${s.rows.length ? list : t`<p>Nothing</p>`}<X-count></X-count>${s.title}` : t`<header><X-count></X-count></header>${list}${s.pick ? t`<X-row .row=${s.pick}></X-row>` : ""}`;
    }
  };
  const define = (k) => customElements.define(P + k, C[k]);
  return { define, all: Object.keys(C) };
}
// templates with ${w} inside of the text: whitespace is a value there. Fine: it is one for the browser too
const ser = (el) => { // with declarative shadow roots, and fields with what they show
  const go = (x) => { if (x.nodeType === 3) return x.data.replace(/&/g, "&amp;").replace(/</g, "&lt;"); if (x.nodeType !== 1) return ""; const a = [...x.attributes].filter((a) => !/^(value|checked)$/.test(a.name)).map((a) => ` ${a.name}="${a.value.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}"`).sort().join("") + (x.localName === "input" ? (x.type === "checkbox" ? (x.checked ? " checked" : "") : ` value="${x.value.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}"`) : ""); return `<${x.localName}${a}>${x.shadowRoot ? `<template shadowrootmode="open">${[...x.shadowRoot.childNodes].map(go).join("")}</template>` : ""}${x.localName === "input" ? "" : [...x.childNodes].map(go).join("") + `</${x.localName}>`}`; };
  return go(el);
};
const every = (root, l = []) => { for (const e of root.querySelectorAll("*")) { l.push(e); if (e.shadowRoot) every(e.shadowRoot, l); } return l; };
const inPage = (e) => e.isConnected;
window.run = async ({ from, ms, only }) => {
  const out = [], end = Date.now() + ms; let programs = 0, steps = 0, kept = 0, missed = 0;
  for (let seed = only || from; only ? seed === only : Date.now() < end && out.length < 6; seed++) {
    n = (seed * 48271) % 2147483647 || 1; programs++; ids = 0; const e0 = errors.length, w0 = warns.length;
    const s = store({ title: one(["Hi", "", "a & b"]), n: pick(4), rows: Array.from({ length: pick(4) }, row), pick: null, left: computed(() => s.rows.filter((r) => !r.done).length) });
    const h = history(s), conf = { ws: one(["", " ", "\n  "]), row: pick(4), list: pick(4), app: pick(4), sh: { tag: !pick(3), row: !pick(3), count: !pick(3), app: !pick(3) } };
    if (!pick(3)) s.pick = s.rows[0] ?? null;
    const f = make(`f${seed}-`, H, s, conf), y = make(`h${seed}-`, Y, s, conf), log = []; f.all.reverse().forEach(f.define);
    const fresh = () => { const e = document.createElement(`f${seed}-app`); document.body.append(e); return e; };
    flush(); await wait(); const a = fresh(); await wait(); const sent = ser(a).replaceAll(`f${seed}-`, `h${seed}-`); a.remove();
    const box = document.createElement("main"); document.body.replaceChildren(box); box.setHTMLUnsafe(sent); const el = box.firstChild, before = every(box);
    const acts = { title: () => (s.title = one(["Hi", "", "yo", "Hi there"])), n: () => s.n++, push: () => s.rows.push(row()), front: () => s.rows.unshift(row()), out: () => s.rows.splice(pick(3), 1), turn: () => s.rows.reverse(), t: () => { const r = one(s.rows); if (r) r.t = one(["Milk", "Tea", "", "a"]); }, done: () => { const r = one(s.rows); if (r) r.done = !r.done; }, tag: () => { const r = one(s.rows); if (r) pick(2) ? r.tags.push("k" + pick(9)) : r.tags.shift(); }, pick: () => (s.pick = pick(2) ? one(s.rows) ?? null : null), undo: () => h.undo(), redo: () => h.redo(), again: () => { s.rows = JSON.parse(JSON.stringify(s.rows)); }, away: () => { el.remove(); }, move: () => { document.body.append(box); } };
    const names = Object.keys(acts), act = () => { const a = one(names); log.push(a); acts[a](); };
    const other = !pick(3); if (other) { act(); act(); }
    const order = y.all.slice(); const how = pick(3); if (how === 1) order.reverse(); else if (how === 2) order.sort(() => pick(3) - 1); // 1: app first
    const sync = !pick(2); for (const k of order) { y.define(k); log.push("+" + k); if (!sync && !pick(4)) { await wait(); log.push("·"); if (other && !pick(3)) act(); } }
    await wait(); box.append(el);
    const say = (m) => out.push(`seed ${seed} ${JSON.stringify(conf)} ${log.join(" ")}: ${m}\n   sent  ${sent}`);
    await wait();
    if (!other && (how === 1 || sync)) { const lost = before.filter((e) => !e.isConnected); if (lost.length) { say(`${lost.length} of ${before.length} new: ${lost.slice(0, 3).map((e) => e.outerHTML)}\n   now   ${ser(el)}`); continue; } kept += before.length; }
    for (let i = 0; i < 6; i++) {
      steps++; await wait(); if (!el.isConnected) box.append(el); await wait(); const b = fresh(); await wait(); const is = ser(el), right = ser(b).replaceAll(`f${seed}-`, `h${seed}-`); b.remove();
      if (is !== right) { say(`step ${i}\n   is    ${is}\n   right ${right}`); break; }
      // each button does its work once
      const btn = every(el).filter((e) => e.localName === "button" && !e.disabled); if (btn.length && !pick(2)) { const g = JSON.stringify(s), x = one(btn), isN = x.parentNode.host?.localName?.endsWith("count") || x.parentNode.localName?.endsWith("count"), was = isN ? s.n : s.rows.concat(s.pick ?? []).reduce((a, r) => a + r.tags.length, 0); x.click(); const now = isN ? s.n : s.rows.concat(s.pick ?? []).reduce((a, r) => a + r.tags.length, 0); if (now - was !== 1 && !(s.pick && !isN && now - was === 2)) { say(`step ${i}: a click counts ${now - was} times`); break; } }
      for (let k = 1 + pick(3); k--; ) act();
    }
    const e = errors.slice(e0); if (e.length && out.length < 6) say("ERROR " + e[0]); missed += warns.slice(w0).filter((x) => /did not match/.test(x)).length;
    h.destroy(); document.body.replaceChildren(); await wait();
    const x = s[Symbol.for("jods.n")].s; void x;
  }
  return [...out, `${programs} programs, ${steps} steps, ${kept} kept, ${missed} times drawn anew, ${out.length} wrong`, ...new Set(warns.map((w) => w.replace(/\d+/g, "N")))].slice(0, 20);
};
