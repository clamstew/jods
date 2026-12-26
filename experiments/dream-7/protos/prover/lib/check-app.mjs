#!/usr/bin/env node
// npx jods check-app <built app or url> [--api vite.config.ts] [--seed 1] [--walks 4] [--steps 26] [--json]
// Uses the app like a careless person, and checks rules that hold for every app. Nobody writes a test.
import { createRequire } from "node:module"; import { execFileSync } from "node:child_process"; import { existsSync } from "node:fs"; import { join, resolve } from "node:path"; import { pathToFileURL } from "node:url";
import { World, loadApi, serve, stats } from "./world.mjs";
const q = JSON.stringify, sum = (rows) => q(rows.map((r) => r.text.replace(/\b\d+:\d\d(:\d\d)?\b|\b\d+ (seconds?|minutes?)\b/g, "#:#"))), exact = (rows) => q(rows.map((r) => r.text)), WORDS = ["Tent", "Soap", "Map", "Blue hat", "Tent", " Rope ", "a <x-injected>b</x-injected> & c", "Cup", "Lamp 2", "  "];
const SENDS = (r) => !/^(GET|HEAD|OPTIONS)$/.test(r.method);
const isUndo = (n) => /^(undo|rückgängig|annuler|deshacer)\b/i.test(n), isRedo = (n) => /^(redo|wiederholen|rétablir|rehacer)\b/i.test(n), isRemove = (n) => /^(remove|delete|entfernen|löschen|×|✕|x)$/i.test(n);
const PAIRS = [["up", "down"], ["move up", "move down"], ["↑", "↓"], ["▲", "▼"], ["left", "right"], ["←", "→"], ["+", "-"], ["+", "−"], ["more", "less"]];
const opposite = (n) => { for (const [a, b] of PAIRS) { if (n.toLowerCase() === a) return b; if (n.toLowerCase() === b) return a; } };
const asTarget = ({ kind, name, nth, rowLabel, row }) => ({ kind, name, nth, rowLabel, row });

/** The first place where two pages differ. What someone typed into a field and the app has not taken over does not count. */
function firstDiff(a, b) {
  const s = (l, both) => (both ? l.bare : l.s);
  for (let i = 0; i < Math.max(a.length, b.length); i++) { const x = a[i], y = b[i], both = x?.typed && y?.bare; if (!x || !y || s(x, both) !== s(y, both)) return { page: x?.h ?? "nothing more", fresh: y?.h ?? "nothing more" }; }
  return null;
}
/** What changed in the stores, in words. */
export function storeDiff(before, after, path = "", out = []) {
  if (Object.is(before, after) || out.length > 5) return out;
  const both = before && after && typeof before === "object" && typeof after === "object" && Array.isArray(before) === Array.isArray(after);
  if (!both) { out.push(before === undefined ? `${path} is new: ${q(after)?.slice(0, 90)}` : after === undefined ? `${path} is gone: ${q(before)?.slice(0, 90)}` : `${path}: ${q(before)?.slice(0, 60)} → ${q(after)?.slice(0, 60)}`); return out; }
  for (const k of new Set([...Object.keys(before), ...Object.keys(after)])) storeDiff(before[k], after[k], Array.isArray(after) ? `${path}[${k}]` : path ? `${path}.${k}` : k, out);
  return out;
}
const say = (s) => { const r = s.on && s.on.row >= 0 ? ` in row ${s.on.row + 1}${s.on.rowLabel ? ` ("${s.on.rowLabel}")` : ""}` : "", t = s.tab === 2 ? "in the second tab: " : "";
  return t + ({ click: () => `click ${s.twice ? "twice " : ""}"${s.on.name}"${r}`, type: () => `type ${q(s.text)} into "${s.on.name}"${r}`, insert: () => `type ${q(s.text)} in the middle of it`, press: () => `press ${s.key}`, leave: () => "leave the field", wait: () => `wait ${s.ms / 1000} seconds`, sleep: () => `the computer sleeps for ${s.ms / 60000} minutes`, reload: () => "reload the page", full: () => "the storage is full from here on", undo: () => "undo", back: () => `click "${s.name}" on the same row`, redo: () => "redo" })[s.do](); };

export class Checker {
  found = new Map(); clicks = {}; sends = new Map(); gets = new Map(); notes = []; tries = 0; dropped = [];
  constructor(env, o = {}) { this.env = env; this.o = { seed: 1, walks: 4, steps: 26, ...o }; let s = (this.o.seed * 7919) | 0; this.random = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  pick(list) { return list[Math.floor(this.random() * list.length)]; }

  // ------------------------------------------------------------------ rules that are looked at after each step
  /** Does one step and gives back what broke, as { rule, key, say }. `quick` leaves out the fresh page. */
  async step(w, s, { quick, only } = {}) {
    const out = [], bad = (rule, text, key = "", more = {}) => { if (!only || only === rule) out.push({ rule, key, say: text, ...more }); };
    const was = w.errors.length, asked = w.requests.length;
    if (s.do === "undo?") return this.checkUndo(w, bad, out);
    const d = await w.act(s); if (!d) return null;
    const p = s.tab === 2 ? w.b : w.a, other = s.tab === 2 ? w.a : w.b; let now = await w.see(p);
    for (const e of w.errors.slice(was)) if (!(e.rule === "console" && (w.full || w.requests.some((r) => r.fail)))) bad(e.rule, e.say, e.say.replace(/\d+/g, "#").slice(0, 60));
    const name = d.on?.name ?? "";
    for (const j of now.junk) if (!d.before.junk.includes(j)) bad("junk", `the page shows ${j}`, "");
    for (const b of now.bad) if (!d.before.bad.some((x) => x.rule === b.rule)) bad(b.rule, b.say, "");
    if (d.typing?.length) { const t = d.typing[0]; if (t.lost) bad("focus", `while typing into "${t.name}" the field lost the focus after "${t.should}"`, name); else if (!/number/.test(d.on.type) || Number(t.is) !== Number(t.should) || t.should === "") bad("typing", t.should === "" ? `"${t.name}" cannot be emptied: it shows "${t.is}" at once` : `typed "${t.should}" into "${t.name}", but it shows "${t.is}"`, name); }
    if (s.do === "press") { const f = d.focus, a = await w.focus(p); if (!a && f) { const again = (await w.controls(p)).find((c) => c.kind === f.kind && c.name === f.name && c.rowLabel === f.rowLabel && !c.disabled); if (again) bad("focus", `after ${s.key} on "${f.name}"${f.row >= 0 ? ` in row ${f.row + 1}` : ""} the focus is gone, although the ${f.kind} is still there`, f.name); } }
    // A name that was typed and then left must stay.
    if (s.do === "leave" && w.typed?.text.trim() && !/number/.test(w.typed.type)) { const t = q(w.typed.text.trim()).slice(1, -1); if (!now.lines.some((l) => l.s.replace(/\\"/g, '"').includes(w.typed.text.trim()) || l.s.includes(t))) bad("typing", `typed ${q(w.typed.text)} into "${w.typed.name}" and left the field: it is gone`, w.typed.name); }
    w.typed = s.do === "type" ? { text: s.text, name, type: d.on.type } : null;
    const changed = sum(d.before.rows) !== sum(now.rows), data = q(d.before.stores) !== q(now.stores);
    if (s.do === "click" && s.tab !== 2) {
      const k = this.walking ? (this.clicks[`${d.on.kind} "${name}"`] ??= { n: 0, did: 0, places: new Set(), on: s.on }) : { places: new Set() };
      k.n++; k.places.add(q([d.before.rows.map((r) => r.label), d.on.row])); if (q(d.before.lines.map((l) => l.s)) !== q(now.lines.map((l) => l.s)) || data || q(d.before.own) !== q(now.own) || w.requests.length > asked) k.did++;
      if (d.on.kind === "check" && d.on.checked === now.lines.find((l) => l.s.startsWith(`field "${name}"`))?.checked) k.did += 0;
      if (isRemove(name) && d.on.row >= 0 && changed && d.before.rows[d.on.row]) { const l = d.before.rows[d.on.row].list, a = d.before.rows.filter((r) => r.list === l), at = d.before.rows.slice(0, d.on.row).filter((r) => r.list === l).length, want = a.filter((_, i) => i !== at), is = now.rows.filter((r) => r.list === l); if (sum(want) !== sum(is) && is.length < a.length) bad("remove", `"${name}" in row ${at + 1} left ${q(is.map((r) => r.label))} and not ${q(want.map((r) => r.label))}`, name); }
    }
    d.changed = changed || data; d.now = now;
    const requests = w.requests.slice(asked);
    // Is the page a drawing of the stores?
    const look = now.hooked && q([now.lines, now.stores, now.own, now.hist.map((h) => h.idx)]); if (!quick && now.hooked && w.mode === "now" && look !== w.looked && (only || !["type", "insert"].includes(s.do) || this.random() < 0.3)) { w.looked = look;
      let diff = firstDiff(now.lines, (await w.fresh(p)).lines);
      for (const ms of [270, 530, 1100]) if (diff) { await w.pass(ms); now = await w.see(p); diff = firstDiff(now.lines, (await w.fresh(p)).lines); }
      if (diff) bad("old", `the page shows ${diff.page}. A new drawing of the same stores shows ${diff.fresh}`, "");
    }
    await w.pass(s.do === "type" || s.do === "insert" || s.do === "leave" ? 350 : 1100);
    for (const r of w.requests.slice(asked)) if (!requests.includes(r)) requests.push(r);
    d.requests = requests; w.last = d;
    for (const e of w.errors.slice(was)) if (!(e.rule === "console" && (w.full || w.requests.some((r) => r.fail))) && !out.some((o) => o.say === e.say)) bad(e.rule, e.say, e.say.replace(/\d+/g, "#").slice(0, 60));
    // The other tab
    if (other && !w.apart) {
      const [x, y] = [await w.see(w.a), await w.see(w.b)];
      if (x.hooked) { for (const k in x.saved) if (q(x.saved[k]) !== q(y.saved[k])) bad("tabs", `the two tabs have different data in "${k}": ${storeDiff(y.saved[k], x.saved[k])[0]}`, k);
        if (!quick && data && (only || this.random() < 0.5)) { const diff = firstDiff(y.lines, (await w.fresh(w.b)).lines); if (diff && firstDiff((await w.see(w.b)).lines, (await w.fresh(w.b)).lines)) bad("old", `the second tab shows ${diff.page}. A new drawing of the same stores shows ${diff.fresh}`, "tab"); } }
      else if (x.storage !== w.first && y.rows.length + x.rows.length && s.do !== "type" && s.do !== "insert" && sum(x.rows) !== sum(y.rows)) bad("tabs", `the first tab shows ${q(x.rows.map((r) => r.label))}, the second one ${q(y.rows.map((r) => r.label))}`, "rows");
    }
    w.data = d.changed && s.do !== "type" && s.do !== "insert" && s.do !== "wait" && s.do !== "reload" ? d : null;
    return out;
  }

  /** Undo gives back the state before the last step, redo the state after it. Also "Up" then "Down", and a box twice. */
  async checkUndo(w, bad, out) {
    const d = w.data; if (!d) return null; w.data = null; const p = w.a, name = d.on?.name ?? d.focus?.name ?? "";
    if (d.step.tab === 2 || isUndo(name) || isRedo(name)) return null;
    const now = await w.see(p); let did = false;
    for (let i = 0; i < now.hist.length; i++) {
      const h = now.hist[i], before = d.before.hist[i]?.now; if (!before || q(before) === q(d.now.hist[i].now) || q(h.now) !== q(d.now.hist[i].now)) continue; did = true;
      await p.evaluate((i) => __c.undo(i), i); await w.settle(); const u = (await w.see(p)).hist[i].now;
      if (q(u) !== q(before)) bad("undo", `undo after "${say(d.step)}" does not give back the state before: ${storeDiff(before, u)[0]}`, "undo");
      await p.evaluate((i) => __c.redo(i), i); await w.settle(); const r = (await w.see(p)).hist[i].now;
      if (q(u) === q(before) && q(r) !== q(h.now)) bad("undo", `redo does not give back the state after "${say(d.step)}": ${storeDiff(h.now, r)[0]}`, "redo");
    }
    const all = await w.controls(p), undo = all.find((c) => c.kind === "button" && isUndo(c.name) && !c.disabled), redo = all.some((c) => c.kind === "button" && isRedo(c.name));
    const fresh = undo && !d.before.lines.some((l) => l.h === `the button "${undo.name}" can be used`);
    if (!did && undo && (redo || fresh) && sum(d.before.rows) !== sum(d.now.rows) && sum(now.rows) === sum(d.now.rows)) {
      did = true; await w.act({ do: "click", on: asTarget(undo) }); const u = await w.see(p);
      if (sum(u.rows) !== sum(d.before.rows)) bad("undo", `"${undo.name}" after "${say(d.step)}" shows ${q(u.rows.map((r) => r.label))}. Before that step it was ${q(d.before.rows.map((r) => r.label))}`, "undo");
      const again = (await w.controls(p)).find((c) => c.kind === "button" && isRedo(c.name) && !c.disabled);
      if (again) { await w.act({ do: "click", on: asTarget(again) }); if (sum(u.rows) === sum(d.before.rows) && sum((await w.see(p)).rows) !== sum(d.now.rows)) bad("undo", `"${again.name}" does not give back what "${say(d.step)}" did`, "redo"); }
    }
    const back = opposite(name);
    if (d.step.do === "click" && d.on.row >= 0 && (back || d.on.kind === "check") && sum(d.before.rows) !== sum(d.now.rows)) {
      const rows = (await w.see(p)).rows; if (sum(rows) === sum(d.now.rows)) {
        const same = (await w.controls(p)).filter((c) => (back ? c.name.toLowerCase() === back : c.kind === "check" && c.name === name) && c.rowLabel === d.on.rowLabel && !c.disabled);
        if (same.length === 1 && d.before.rows.filter((r) => r.label === d.on.rowLabel).length === 1) { did = true; await w.act({ do: "click", on: asTarget(same[0]) }); const r = await w.see(p); if (sum(r.rows) !== sum(d.before.rows)) bad("opposite", back ? `"${name}" and then "${same[0].name}" on "${d.on.rowLabel}" gives ${q(r.rows.map((x) => x.label))} and not ${q(d.before.rows.map((x) => x.label))}` : `clicking "${name}" twice does not give back what was there`, name); }
      }
    }
    await w.pass(1100); return did ? out : null;
  }

  // ------------------------------------------------------------------ a careless person
  async next(w) {
    const c = (await w.controls()).filter((x) => !x.disabled), rows = (await w.see()).rows.length, plan = [];
    if (!c.length) return [{ do: "wait", ms: 1000 }];
    const novel = c.filter((x) => x.kind === "button" && !this.used[x.name] && !isRemove(x.name)); if (novel.length && this.random() < 0.6) { const x = this.pick(novel); this.used[x.name] = 1; return [{ do: "click", on: asTarget(x) }]; }
    const r = this.random(), top = c.filter((x) => (x.kind === "field" || x.kind === "select") && (x.row < 0 || c.every((y) => y.row >= 0)));
    const value = (f) => {
      if (f.options) return this.pick(f.options);
      if (f.type === "number") { const lo = f.min === "" ? 1 : +f.min; return String(Math.max(lo, Math.min(+(f.max || 9), this.pick([1, 2, 3, 2, 5])))); }
      if (f.type === "email") return "ada@example.com"; if (f.type === "date") return "2026-06-1" + Math.floor(this.random() * 9); if (f.type === "time") return "1" + Math.floor(this.random() * 9) + ":30"; if (f.type === "month") return "2026-06"; if (f.type === "url") return "https://example.com"; if (f.type === "tel") return "0301234567"; if (f.type === "color") return "#aa3300";
      if (this.gets.has(f.name) || f.type === "search") return this.pick(this.words?.length ? this.words : ["te", "a", "mi", "g", "zz"]);
      if (/quantity|amount|price|minutes|age|year|count/i.test(f.name)) return String(this.pick([1, 2, 7, 12])); const there = c.filter((x) => x.kind === "field" && x.row >= 0 && x.type !== "number" && x.value); return there.length && this.random() < 0.25 ? this.pick(there).value : this.pick(WORDS);
    };
    if (top.length && r < (rows < 3 ? 0.6 : 0.3)) {
      const f = this.pick(top), group = f.form >= 0 ? top.filter((x) => x.form === f.form) : [f];
      for (const g of group) if (g.value === "" || g === f || this.random() < 0.3) plan.push({ do: "type", on: asTarget(g), text: value(g) });
      for (const g of c.filter((x) => x.form === f.form && f.form >= 0 && /check|radio/.test(x.kind) && x.row < 0 && this.random() < 0.4)) plan.push({ do: "click", on: asTarget(g) });
      const button = c.find((x) => x.form === f.form && f.form >= 0 && x.kind === "button" && x.type === "submit" && x.row < 0) ?? (f.form >= 0 ? null : c.find((x) => x.kind === "button" && x.row < 0 && c.indexOf(x) > c.indexOf(f)));
      if (f.form >= 0) plan.push(button && this.random() < 0.5 ? { do: "click", on: asTarget(button) } : { do: "press", key: "Enter" }); else if (button && this.random() < 0.5) plan.push({ do: "click", on: asTarget(button) });
      return plan;
    }
    if (r < 0.38) { const f = c.filter((x) => x.kind === "field" && x.row >= 0); if (f.length) { const g = this.pick(f); return [{ do: "type", on: asTarget(g), text: value(g) }, { do: "leave" }]; } }
    if (r < 0.42) return [{ do: "wait", ms: this.pick([1000, 6000, 61000]) }];
    const can = c.filter((x) => /button|check|radio|link/.test(x.kind) && (rows < 7 || !/^(add|new|start|create)/i.test(x.name))); if (!can.length) return [{ do: "wait", ms: 1000 }];
    const names = [...new Set(can.map((x) => x.name))].sort((a, b) => (this.used[a] ?? 0) - (this.used[b] ?? 0)), name = this.random() < 0.6 ? this.pick(names.slice(0, 3)) : this.pick(names), same = can.filter((x) => x.name === name), x = same[Math.floor(this.random() * same.length)];
    if (isRemove(name) && rows < 3 && this.random() < 0.6) return this.next(w);
    this.used[name] = (this.used[name] ?? 0) + 1;
    if (x.kind === "button" && this.random() < 0.15) return [{ do: "click", on: asTarget(x) }, { do: "press", key: "Enter" }];
    return [{ do: "click", on: asTarget(x) }];
  }

  async walk(number) {
    const w = await World.open(this.env, { second: number % 2 === 1 }), steps = []; this.used = {}; w.first = (await w.see()).storage; if (!(await w.see()).lines.length) this.empty = true;
    if (number === 0) { for (const e of w.errors) await this.report({ rule: e.rule, key: "start", say: e.say }, []); for (const t of await w.a.evaluate(() => __c.a11y())) await this.report({ rule: "a11y", key: t.slice(0, 80), say: t }, []); }
    const states = []; let since = 0;
    while (steps.length < this.o.steps && !this.done) {
      for (const s of await this.next(w)) {
        const list = [s]; if (this.random() < 0.75) list.push({ do: "undo?" });
        for (const x of list) {
          this.walking = true; const out = await this.step(w, x); this.walking = false; if (!out) continue; steps.push(x); since++;
          if (x.do !== "undo?" && w.last?.requests.length) for (const r of w.last.requests) {
            if (r.reply) try { const names = r.reply.match(/"(?:name|title|label)":"([^"\\]{3,40})"/g)?.map((m) => m.split('"')[3].toLowerCase()) ?? []; this.words = [...new Set([...(this.words ?? []), ...names.flatMap((n) => [n.slice(0, 3), n.split(" ").at(-1).slice(0, 4)])])].slice(0, 12); } catch {}
            if (x.do === "type" && !SENDS(r) && x.text.trim() && decodeURIComponent(r.url.replace(/\+/g, " ")).includes(x.text.trim())) this.gets.set(x.on.name, x.on); const key = `${x.on?.name}|${r.method} ${r.url.split("?")[0]}`;
            if (SENDS(r) && !this.sends.has(key)) this.sends.set(key, { steps: steps.slice(0, -1), last: x });
          }
          for (const v of out) if (await this.report(v, steps.slice())) since = 0;
        }
        const now = await w.see(); if (s.do !== "type") states.push({ n: steps.length, rows: now.rows.length });
        if (now.lines.length < 3 && steps.length > 3) return void (await w.close());
      }
      if (this.random() < 0.05) { const out = await this.step(w, { do: "reload" }); if (out) steps.push({ do: "reload" }); for (const v of out ?? []) await this.report(v, steps.slice()); }
      if (w.errors.length > 30) break;
    }
    for (const t of await w.a.evaluate(() => __c.a11y())) await this.report({ rule: "a11y", key: t.slice(0, 80), say: t }, steps.slice());
    if ((await w.see()).storage !== w.first) this.saves = true;
    await w.close(); return { steps, states };
  }

  // ------------------------------------------------------------------ things that go wrong around the app
  /** Does all steps in a new world. Null when one of them is not possible any more. */
  async replay(steps, o = {}) { const w = await World.open(this.env, o); w.first = (await w.see()).storage; w.apart = o.apart; for (const s of steps) { if (o.before) await o.before(w, s); const out = await this.step(w, s, { quick: true }); if (!out && !o.loose && s.do !== "undo?") { await w.close(); return null; } } return w; }
  probes = {
    /** Typing goes on while something else happens. The result is the same as when it happens after typing. */
    interrupt: async (steps, { field, event }) => {
      const run = async (late) => {
        const w = await this.replay(steps, { second: this.saves, loose: false }); if (!w) return null; const p = w.a, out = [];
        const c = await w.point(p, field); if (!c || c.type === "number") { await w.close(); return null; }
        await p.bringToFront(); await p.mouse.move(c.x, c.y); await p.mouse.down(); await p.mouse.up(); await w.settle();
        const middle = Math.ceil((c.value ?? "").length / 2); await p.evaluate((n) => __c.caret(n), middle); for (const k of "XY") await p.keyboard.press(k); await w.settle(); const typed = (await w.focus(p))?.value; await w.pass(this.o.fast ? 0 : 350);
        const f = await w.focus(p); if (typed?.includes("XY") && f?.value !== typed) { await w.close(); return late ? null : { out: [{ rule: "typing goes on", key: "text", say: `someone typed "${typed}" into "${field.name}", and a third of a second later it ${f ? `shows "${f.value}"` : "has lost the focus"}` }] }; } if (!f || !f.value?.includes("XY")) { await w.close(); return null; }
        const happen = async () => { if (event.do === "wait") await w.pass(event.ms); else { const r = await w.act({ ...event, tab: 2 }); if (!r) return false; await w.pass(400); if (event.do === "type") { await w.act({ do: "press", key: "Enter", tab: 2 }); await w.pass(400); } } return true; };
        const what = event.do === "wait" ? `${event.ms / 1000} seconds passed` : `someone did this in another tab: ${say(event)}${event.do === "type" ? ", press Enter" : ""}`;
        if (!late) {
          if (!(await happen())) { await w.close(); return null; } await p.bringToFront(); const s = await p.evaluate(() => ({ ...__c.sameFocus(), value: __c.focused.value, sel: (() => { try { return __c.focused.selectionStart; } catch { return null; } })() }));
          if (!s.same && !s.disabled) out.push({ rule: "typing goes on", key: "focus", say: `someone was typing in "${field.name}", then ${what}: the field lost the focus` });
          else if (s.value !== f.value) out.push({ rule: "typing goes on", key: "text", say: `someone typed "${f.value}" into "${field.name}", then ${what}: now it shows "${s.value}"` });
          else if (s.sel !== null && f.sel && s.sel !== f.sel[0]) out.push({ rule: "typing goes on", key: "caret", say: `the caret in "${field.name}" jumped while ${what}` });
          if (!out.length && w.b && event.do !== "wait") { const [x, y] = [await w.see(w.a), await w.see(w.b)], mine = f.row, skip = (r) => r.filter((l) => !l.text.includes("XY") && l.label !== field.rowLabel).map((l) => l.text); if (q(skip(x.rows)) !== q(skip(y.rows))) out.push({ rule: "typing goes on", key: "tabs", say: `someone types in "${field.name}", and ${what}: the page does not show it` }); }
        }
        if (!out.length) { await p.keyboard.press("Z"); await w.settle(); await p.keyboard.press("Tab"); await w.settle(); await w.pass(400); if (late && !(await happen())) { await w.close(); return null; } await w.pass(1300); }
        const end = await w.see(), other = w.b && (await w.see(w.b)); await w.close(); return { out, rows: end.rows, value: f.value.replace("XY", "XYZ"), other: other?.rows };
      };
      const a = await run(false); if (!a) return null; if (a.out.length) return a.out[0]; const b = await run(true); if (!b) return null;
      const said = `typed "${a.value}" into "${field.name}"${field.row >= 0 ? ` in row ${field.row + 1}` : ""}, and meanwhile ${event.do === "wait" ? "time passed" : `in another tab: ${say(event)}`}`;
      if (sum(a.rows) !== sum(b.rows)) return { rule: "typing goes on", key: "end", say: `${said}. In the end the page has ${q(a.rows.map((r) => r.label))}. When the same happens one after the other, it has ${q(b.rows.map((r) => r.label))}` };
      if (a.other && field.row >= 0 && this.syncs && sum(a.rows) !== sum(a.other)) return { rule: "typing goes on", key: "tabs", say: `${said}. In the end the tabs show different things` };
      return null;
    },
    /** Answers that come in the wrong order give the same page as answers that come in the right one. */
    late: async (steps, { field, texts }) => {
      const run = async (turn) => { const w = await this.replay(steps); if (!w) return null; w.mode = "hold"; for (const text of texts) { if (!(await w.act({ do: "type", on: field, text }))) { await w.close(); return null; } await w.pass(700); } const n = w.held.length; if (n < 2) { await w.close(); return null; } while (w.held.length) { const go = turn ? w.held.pop() : w.held.shift(); await go(); await w.settle(); } w.mode = "now"; await w.settle(); await w.pass(60); const s = await w.see(); await w.close(); return s; };
      const a = await run(true), b = a && (await run(false)); if (!a || !b) return null; const d = firstDiff(a.lines.map((l) => ({ ...l, typed: false })), b.lines); return d ? { rule: "late answer", key: field.name, say: `typed ${texts.map((t) => q(t)).join(", then ")} into "${field.name}". The first answer came last, and now the page shows ${d.page}. With the answers in order it shows ${d.fresh}` } : null;
    },
    /** A request that fails: nothing typed is lost, the page says something, and trying again works. */
    fails: async (steps, { last, how, get }) => {
      const run = async (fail) => {
        const w = await this.replay(steps); if (!w) return null; const before = await w.see(); let said = null; const act = async () => { const r = await w.act(last); await w.pass(700); return r; };
        if (fail) {
          w.mode = how; const errors = w.errors.length; if (!(await act())) { await w.close(); return null; } w.mode = "now"; if (!w.requests.some((r) => r.fail)) { await w.close(); return null; }
          const s = await w.see(), e = w.errors.slice(errors).find((e) => e.rule === "error"), what = how === "offline" ? "the server cannot be reached" : how === "page" ? "the answer is an error page" : "the answer is an error";
          if (e) said = { rule: "failed request", key: "error", say: `${say(last)}, ${what}: ${e.say}` };
          const fields = (x) => x.lines.filter((l) => /^field/.test(l.s)), lost = !get && fields(before).find((l) => /= "[^"]/.test(l.s) && !fields(s).some((m) => m.s === l.s || (m.bare && m.bare.split('"')[1] === l.s.split('"')[1] && m.s.includes(l.s.split("= ")[1].split('" ')[0]))));
          if (!said && lost) said = { rule: "failed request", key: "lost", say: `${say(last)}, ${what}. Before that, ${lost.h}. Now that is gone` };
          if (!said && !get && !firstDiff(s.lines.map((l) => ({ ...l, typed: false })), before.lines)) said = { rule: "failed request", key: "silent", say: `${say(last)}, ${what}: the page says nothing about it` };
          if (said) { await w.close(); return { said }; }
          if (get) await w.act({ ...last, text: last.text + "q" }); 
          const r = await act(); if (!r) { await w.close(); return { said: { rule: "failed request", key: "stuck", say: `${say(last)}, ${what}. After that "${last.on.name}" cannot be used any more, so nobody can try again` } }; }
        } else { if (get) { await act(); await w.act({ ...last, text: last.text + "q" }); } else await w.pass(740); if (!(await act())) { await w.close(); return null; } }
        await w.pass(6200); const s = await w.see(); await w.close(); return { s }; // after the next round of what the page asks by itself
      };
      const a = await run(true); if (!a) return null; if (a.said) return a.said; const b = await run(false); if (!b) return null; const d = firstDiff(a.s.lines.map((l) => ({ ...l, typed: false })), b.s.lines);
      return d ? { rule: "failed request", key: "again", say: `${say(last)} failed once, and then worked. Now the page shows ${d.page}. Without the failure it shows ${d.fresh}` } : null;
    },
    /** Two quick clicks send once. */
    twice: async (steps, { last }) => {
      const w = await this.replay(steps); if (!w) return null; w.mode = "hold"; const n = w.requests.length;
      if (last.do === "press") { await w.act(last); await w.a.keyboard.press(last.key); } else { const c = await w.point(w.a, last.on); if (!c) { await w.close(); return null; } await w.a.mouse.move(c.x, c.y); for (let i = 0; i < 2; i++) { await w.a.mouse.down(); await w.a.mouse.up(); await w.settle(); await w.pass(60); } } await w.pass(300);
      const sent = w.requests.slice(n).filter(SENDS), same = sent.filter((r, i) => sent.findIndex((x) => x.url === r.url && x.body === r.body && x.method === r.method) !== i); await w.close();
      return same.length ? { rule: "sent twice", key: same[0].url, say: `${say({ ...last, twice: true })} sent ${same[0].method} ${same[0].url} twice, with the same content` } : null;
    },
    /** Someone goes on typing while something is being sent. */
    sending: async (steps, { last }) => {
      const w = await this.replay(steps); if (!w) return null; w.mode = "hold"; if (!(await w.act(last)) || !w.held.length) { await w.close(); return null; }
      const f = (await w.controls()).filter((c) => c.kind === "field" && !c.disabled && !/number|email|date|search/.test(c.type)).at(-1), c = f && (await w.point(w.a, f)); if (!c) { await w.close(); return null; }
      await w.a.mouse.move(c.x, c.y); await w.a.mouse.down(); await w.a.mouse.up(); await w.a.keyboard.press("End"); for (const k of "XY") await w.a.keyboard.press(k); await w.settle(); const f0 = await w.focus(); if (!f0?.value?.includes("XY")) { await w.close(); return null; }
      for (const go of w.held.splice(0)) await go(); w.mode = "now"; await w.settle(); await w.pass(60); const s = await w.see(); await w.close();
      return s.lines.some((l) => l.s.includes("XY")) ? null : { rule: "typing goes on", key: "answer", say: `${say(last)}, and while that is on its way someone types into "${f.name}". When the answer comes, what they typed is gone` };
    },
    /** What asks the server again and again goes on after one failure. */
    polls: async (steps) => {
      const w = await this.replay(steps); if (!w) return null; let n = w.requests.length; const count = () => { const c = {}; for (const r of w.requests.slice(n)) if (!SENDS(r)) c[r.url] = (c[r.url] ?? 0) + 1; return c; };
      for (let i = 0; i < 20; i++) await w.pass(1000); const c = count(), url = Object.keys(c).find((u) => c[u] >= 3); if (!url) { await w.close(); return null; }
      w.mode = "error"; n = w.requests.length; for (let i = 0; i < 20 && !count()[url]; i++) await w.pass(1000); w.mode = "now"; n = w.requests.length; for (let i = 0; i < 20; i++) await w.pass(1000); const after = count()[url] ?? 0, e = w.errors.find((e) => e.rule === "error"); await w.close();
      return e ? { rule: "failed request", key: "poll", say: `${url} fails once: ${e.say}` } : after ? null : { rule: "failed request", key: "poll", say: `the page asks for ${url} again and again. After one failure it never asks again` };
    },
    /** With a full storage the page works as always. */
    full: async (steps, { at }) => {
      const run = async (full) => { const w = await World.open(this.env); w.full = full; for (let i = 0; i < steps.length; i++) { if (i === at && full) await w.a.evaluate(() => { __c.full = true; }); await this.step(w, steps[i], { quick: true }); } const s = await w.see(), e = w.errors.find((e) => e.rule === "error"); await w.close(); return { s, e }; };
      const a = await run(true); if (a.e) return { rule: "full storage", key: "error", say: `the storage is full: ${a.e.say}` }; const b = await run(false), d = firstDiff(a.s.lines.map((l) => ({ ...l, typed: false })), b.s.lines); return d ? { rule: "full storage", key: "page", say: `with a full storage the page shows ${d.page}. Without that it shows ${d.fresh}` } : null;
    },
    /** What was saved is damaged: the page starts and can be used. */
    damage: async (steps, { how }) => {
      const w = await this.replay(steps, { loose: true }); await w.pass(400); const entries = await w.a.evaluate(() => Object.entries(localStorage)); await w.close(); if (!entries.length) return null;
      const deep = (v, f) => (Array.isArray(v) ? f(v) ?? v.map((x) => deep(x, f)) : v && typeof v === "object" ? f(v) ?? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, deep(x, f)])) : v);
      const ways = { "is cut off": (t) => t.slice(0, Math.ceil(t.length / 2)), "has a text where a list was": (t) => q(deep(JSON.parse(t), (v) => (Array.isArray(v) ? "damaged" : undefined))), "is null": () => "null" };
      const bad = entries.map(([k, t]) => { try { return [k, ways[how](t)]; } catch { return [k, '"damaged"']; } });
      const x = await World.open(this.env, { storage: bad }), e = x.errors[0], s = await x.see(), c = await x.controls(); const clean = await World.open(this.env), want = (await clean.controls()).filter((c) => c.row < 0), gone = want.find((k) => !c.some((y) => y.kind === k.kind && y.name === k.name)); await clean.close();
      const err = x.errors.find((e) => e.rule === "error"); let r = null; const what = `what was saved ${how} (${bad[0][0]} = ${bad[0][1].slice(0, 50)})`;
      if (err) r = { rule: "damaged storage", key: "error", say: `${what}: ${err.say}` }; else if (gone) r = { rule: "damaged storage", key: "empty", say: `${what}: the page does not even show the ${gone.kind} "${gone.name}"${e ? ". " + e.say : ""}` }; else if (s.junk.length) r = { rule: "damaged storage", key: "junk", say: `${what}: the page shows ${s.junk[0]}` };
      else { const before = sum(s.rows); for (const st of steps.slice(0, 8)) await this.step(x, st, { quick: true }); const now = await x.see(); if (sum(now.rows) !== before && now.rows.length) { await x.pass(400); await x.a.reload(); await x.settle(); const again = await x.see(); if (sum(again.rows) !== sum(now.rows) && !again.rows.length) r = { rule: "damaged storage", key: "saves", say: `${what}: after that nothing is saved any more` }; } }
      await x.close(); return r;
    },
    /** After a reload the saved data is the same, and the lists look the same, also when the computer slept. */
    reload: async (steps, { ms }) => {
      const w = await this.replay(steps, { loose: true }); await w.pass(400); if ((await w.see()).storage === w.first) { await w.close(); return null; }
      if (ms) { await w.asleep(ms); await w.pass(1300); }
      // A new tab beside the old one, looked at three times: a clock that ticks may be a moment behind
      const clean = (s) => q(s?.replace(/ (aria-label|data-testid|type|class|maxlength)=\S+/g, "") ?? "gone"), n = await w.tab(); let r = null, b, c;
      for (let i = 0; i < 3; i++) { b = await w.see(); c = await w.see(n); if (exact(b.rows) === exact(c.rows)) break; await w.pass(270); }
      if (exact(b.rows) !== exact(c.rows) && (c.rows.length || !b.hooked)) { const i = Math.max(0, b.rows.findIndex((x, i) => x.text !== c.rows[i]?.text)); r = { rule: "reload", key: ms ? "sleep" : "rows", say: `${ms ? `after ${Math.round(ms / 1000)} seconds of sleep` : "before a reload"} row ${i + 1} is ${clean(b.rows[i]?.text)}, after it ${clean(c.rows[i]?.text)}` }; }
      await w.drop(); b = await w.see(); await w.a.reload(); await w.settle(); c = await w.see(); const undo = (await w.controls()).find((x) => isUndo(x.name) && !x.disabled);
      if (b.hooked) for (const k in b.saved) { const d = storeDiff(b.saved[k], c.saved[k]); if (d.length && !r) r = { rule: "reload", key: "data", say: `the data in "${k}" is not the same after a reload: ${d[0]}` }; }
      if (!r && !ms && undo && c.rows.length) { const n = c.rows.length; await w.act({ do: "click", on: asTarget(undo) }); const u = await w.see(); if (!u.rows.length) r = { rule: "reload", key: "undo", say: `after a reload "${undo.name}" can be used, and it empties the page: ${n} rows are gone` }; }
      await w.close(); return r;
    },
  };

  /** Shorter and shorter, as long as the same rule breaks. */
  async report(v, steps, probe) {
    const id = `${v.rule}|${v.rule === "a11y" || v.rule === "console" || v.rule === "error" ? v.key : v.rule === "typing" || v.rule === "remove" || v.rule === "opposite" || v.rule === "late answer" ? v.key : v.rule === "failed request" ? v.key : v.rule === "typing goes on" && v.key === "answer" ? v.key : ""}`;
    if (this.found.has(id)) return false; if (this.dropped.filter((d) => d.id === id).length > 1) return false;
    const breaks = async (list) => {
      this.tries++; if (probe) { const r = await this.probes[probe.name](list, probe.with); return r && r.rule === v.rule && (r.key === v.key || v.rule === "typing goes on") ? r : null; }
      const tab = list.some((s) => s.tab === 2) || v.rule === "tabs" || (v.rule === "old" && v.key === "tab"), w = await World.open(this.env, { second: tab }); w.first = (await w.see()).storage; let r = v.key === "start" ? w.errors.map((e) => ({ rule: e.rule, key: "start", say: e.say }))[0] : null;
      if (!r && v.rule === "a11y" && !list.length) { const t = (await w.a.evaluate(() => __c.a11y())).find((t) => t.slice(0, 80) === v.key); r = t && { ...v }; }
      const log = [];
      for (const s of list) { const out = await this.step(w, s, { quick: v.rule !== "old", only: v.rule }); if (s.do !== "undo?" && w.last?.step === s) log.push({ s, on: w.last.on, d: storeDiff(w.last.before.stores, w.last.now.stores).slice(0, 3), requests: w.last.requests }); r = out?.find((o) => o.rule === v.rule && (v.rule !== "typing" || o.key === v.key)) ?? r; if (r) break; }
      if (!r && v.rule === "a11y") { const t = (await w.a.evaluate(() => __c.a11y())).find((t) => t.slice(0, 80) === v.key); r = t && { ...v }; }
      await w.close(); return r && { ...r, log };
    };
    const t = performance.now(); let best = steps, r = await breaks(steps); if (!r) { this.dropped.push({ id, say: v.say, n: steps.length }); return false; }
    this.found.set(id, null);
    for (let size = Math.ceil(best.length / 2); size >= 1 && performance.now() - t < (this.o.shrink ?? 15000); size = size === 1 ? 0 : Math.ceil(size / 2)) for (let i = best.length - size; i > -size && performance.now() - t < (this.o.shrink ?? 15000); i -= size) { const list = best.filter((_, k) => k < Math.max(i, 0) || k >= i + size); if (list.length === best.length) continue; const x = await breaks(list).catch(() => null); if (x) { best = list; r = x; } }
    const lines = []; let log = r.log ?? []; if (probe) { const w = await this.replay(best, { loose: true }).catch(() => null); await w?.close(); }
    for (const s of best) { const l = log.find((l) => l.s === s); lines.push({ step: s.do === "undo?" ? "undo, and redo" : say(l?.on ? { ...s, on: asTarget(l.on) } : s), store: l?.d ?? [] }); }
    this.found.set(id, { id, ...r, steps: lines, log: undefined, ms: Math.round(performance.now() - this.t0) }); this.o.on?.(this.found.get(id)); if (this.o.stop && !this.o.known?.includes(id)) this.done = true; return true;
  }

  /** Does a button do something in one of the rows, or in one of the situations after the first steps? */
  async works(steps, on) {
    const w = await this.replay(steps, { loose: true }); let did = false;
    for (const c of (await w.controls()).filter((c) => c.kind === on.kind && c.name === on.name && !c.disabled)) { const d = await w.act({ do: "click", on: asTarget(c) }), s = await w.see(); if (d && (q(d.before.lines.map((l) => l.s)) !== q(s.lines.map((l) => l.s)) || q(d.before.stores) !== q(s.stores))) { did = true; break; } }
    await w.close(); return did;
  }

  /** Not by chance: each button of a row once, in a list where two rows have the same name, and undo after each. */
  async each(base) {
    const w = await World.open(this.env), steps = []; w.first = (await w.see()).storage; let first;
    for (const s of base) if (await this.step(w, s, { quick: true })) { steps.push(s); if (!first && (await w.see()).rows.length) first = steps.slice(); }
    for (const s of first ?? []) if (s.do !== "undo?" && (await this.step(w, s, { quick: true }))) steps.push(s);
    const of = async (name) => (await w.controls()).filter((c) => c.row >= 0 && /button|check/.test(c.kind) && !c.disabled && !isUndo(c.name) && !isRedo(c.name) && (!name || c.name === name)), names = [...new Set((await of()).map((c) => c.name))].slice(0, 12);
    this.walking = true;
    for (const [name, last] of [...names.filter((n) => !isRemove(n)).map((n) => [n]), ...names.filter(isRemove).flatMap((n) => [[n], [n, true]])]) {
      const same = await of(name); if (!same.length || this.done) continue;
      for (const s of [{ do: "click", on: asTarget(last ? same.at(-1) : same[Math.floor((same.length - 1) / 2)]) }, { do: "undo?" }]) { const out = await this.step(w, s); if (!out) continue; steps.push(s); this.walking = false; for (const v of out) await this.report(v, steps.slice()); this.walking = true; }
    }
    this.walking = false; await w.close();
  }

  async run() {
    this.t0 = performance.now(); const walks = [], laps = (this.laps = {}); let lt = this.t0; const lap = (n) => { laps[n] = Math.round((laps[n] ?? 0) + performance.now() - lt); lt = performance.now(); };
    for (let i = 0; i < this.o.walks && !this.done; i++) { const r = await this.walk(i).catch((e) => { this.notes.push(String(e.message).slice(0, 200)); return null; }); if (r) walks.push(r); }
    lap("walks"); const lanes = Array.from({ length: this.o.lanes ?? 4 }, () => Promise.resolve()), waiting = []; let free = lanes.length; const one = async (name, steps, w) => { if (this.done) return; const r = await this.probes[name](steps, w).catch((e) => { this.notes.push(`${name}: ${String(e.message).slice(0, 160)}`); return null; }); if (r) await this.report(r, steps, { name, with: w }); };
    const probe = async (name, steps, w) => { while (!free) await Promise.race(waiting); free--; const p = one(name, steps, w).finally(() => { free++; waiting.splice(waiting.indexOf(p), 1); }); waiting.push(p); }, all = async (n) => { await Promise.all(waiting); lap(n); };
    // The start of a walk that has the most rows, so that there is something to break
    const good = walks.flatMap(({ steps, states }) => states.filter((s) => s.rows >= 2 && s.rows <= 5).slice(0, 12).map((s) => ({ steps: steps.slice(0, s.n), rows: s.rows }))).sort((a, b) => Math.min(b.rows, 3) - Math.min(a.rows, 3) || a.steps.length - b.steps.length); let base = good[0]?.steps ?? walks[0]?.steps ?? [];
    this.syncs = !this.found.has("tabs|");
    // The same with fewer steps: only what was filled in above the lists
    { const few = base.filter((s) => s.do === "press" || (s.on && s.on.row < 0 && !isUndo(s.on.name) && !isRedo(s.on.name))); if (few.length < base.length && !this.done) { const w = await this.replay(few, { loose: true }).catch(() => null), n = w ? (await w.see()).rows.length : 0; await w?.close(); if (n >= 3) base = few; } }
    if (!this.done && base.length) await this.each(base).catch((e) => this.notes.push("each: " + String(e.message).slice(0, 160))); lap("each");
    if (this.saves) { for (const g of [good[0], good[Math.floor(good.length / 2)]].filter(Boolean)) await probe("reload", g.steps, { ms: 0 }); await probe("reload", base, { ms: 600000 }); await probe("reload", base, { ms: 40000 });
      for (const how of ["is cut off", "has a text where a list was", "is null"]) await probe("damage", base, { how }); const long = walks[0]?.steps.filter((s) => s.do !== "reload").slice(0, 14) ?? []; await probe("full", long, { at: 2 }); }
    await all("storage"); { const w = await this.replay(base, { loose: true }), c = (await w.controls()).filter((c) => !c.disabled); await w.close(); const fields = [], rows = c.filter((x) => x.kind === "field" && x.row >= 0 && x.type !== "number"), max = Math.max(...rows.map((x) => x.row));
      if (rows.length) fields.push(rows.find((x) => x.row === Math.max(1, max - 1)) ?? rows[0]); for (const f of c.filter((x) => x.kind === "field" && x.row < 0 && x.type !== "number").slice(0, 4)) fields.push(f);
      for (const f of fields) { const field = asTarget(f); for (const ms of [6000]) await probe("interrupt", base, { field, event: { do: "wait", ms } });
        if (!this.saves || !this.syncs) continue; const seen = new Set(); for (const b of c.filter((x) => x.row === 0 && f.row !== 0 && /button|check/.test(x.kind) && !/^up$/i.test(x.name))) if (!seen.has(b.name) && seen.add(b.name) && seen.size < (f.row < 0 ? 2 : 5)) await probe("interrupt", base, { field, event: { do: "click", on: asTarget(b) } });
        const add = c.find((x) => x.kind === "field" && x.row < 0 && x.type === "text"); if (add && c.filter((x) => x.form === add.form && x.kind === "field" && x.row < 0).length === 1) await probe("interrupt", base, { field, event: { do: "type", on: asTarget(add), text: "Lamp" } }); } }
    await all("typing"); const words = this.words?.length > 1 ? this.words : ["te", "mint"];
    for (const [, on] of this.gets) { const texts = [words[0], words.find((w) => w.slice(0, 2) !== words[0].slice(0, 2)) ?? "zz"], field = asTarget(on); await probe("late", [], { field, texts }); await probe("late", [], { field, texts: [...texts].reverse() }); for (const how of ["error", "offline"]) await probe("fails", [], { last: { do: "type", on: field, text: texts[0] }, how, get: true }); }
    for (const [, { steps, last }] of [...this.sends].slice(0, 6)) { await probe("twice", steps, { last }); await probe("sending", steps, { last }); for (const how of ["error", "offline", "page"]) await probe("fails", steps, { last, how }); }
    if (!this.sends.size && !this.gets.size && walks[0]) { /* no server */ } await probe("polls", []); await all("probes");
    // Buttons that never did anything, in many different places
    for (const [name, k] of Object.entries(this.clicks)) if (!k.did && k.n >= 3 && !(await this.works(base, k.on))) if (this.done) break; else this.found.set("dead|" + name, { id: "dead|" + name, rule: "does nothing", key: name, say: `the ${name} was clicked ${k.n} times in ${k.places.size} different situations${k.on.row >= 0 ? ", also in each row of a longer list" : ""}, and never did anything`, steps: [] });
    return { laps, worlds: stats.worlds, found: [...this.found.values()].filter(Boolean), ms: Math.round(performance.now() - this.t0), notes: this.notes, dropped: this.dropped, steps: stats.steps, tries: this.tries, clicks: Object.fromEntries(Object.entries(this.clicks).map(([k, v]) => [k, `${v.did}/${v.n}`])), sends: [...this.sends.keys()], gets: [...this.gets.keys()], saves: !!this.saves };
  }
}

export function print(r) {
  const out = []; for (const f of r.found) { out.push(`\n✗ ${f.rule.toUpperCase()}: ${f.say}`); f.steps.forEach((s, i) => { out.push(`   ${i + 1}. ${s.step}`); for (const d of s.store) out.push(`        store: ${d.replace(/^\[\d+\]\./, "")}`); }); }
  return out.join("\n") + `\n\n${r.found.length ? `${r.found.length} rule${r.found.length > 1 ? "s" : ""} broken` : "Nothing found"} in ${(r.ms / 1000).toFixed(0)} seconds. Tried: ${Object.entries(r.clicks).map(([k, v]) => `${k} ${v}`).join(", ")}`;
}
export async function launch() { const { chromium } = createRequire(import.meta.url)(join(execFileSync("npm", ["root", "-g"], { encoding: "utf8" }).trim(), "playwright")); return chromium.launch(); }
export async function checkApp(browser, target, o = {}) { const site = await serve(target), env = { browser, site, api: await loadApi(o.api), nohook: o.nohook }; try { return await new Checker(env, o).run(); } finally { site.close(); } }
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const a = process.argv.slice(2), get = (n) => { const i = a.indexOf("--" + n); return i < 0 ? undefined : a.splice(i, 2)[1]; }, o = {}; for (const n of ["api", "seed", "walks", "steps"]) { const v = get(n); if (v !== undefined) o[n] = n === "api" ? v : Number(v); } const json = a.includes("--json"), target = a.find((x) => !x.startsWith("--"));
  if (!target) { console.log("npx jods check-app <built app or url> [--api vite.config.ts] [--seed 1]"); process.exit(2); }
  const browser = await launch(), r = await checkApp(browser, /^https?:/.test(target) ? target : resolve(target), o); console.log(json ? q(r, null, 1) : print(r)); if (r.notes.length || a.includes("--debug")) console.error("notes", r.notes, r.dropped, r.laps, r.worlds); await browser.close(); process.exit(r.found.length ? 1 : 0);
}
