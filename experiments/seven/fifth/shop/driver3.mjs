import { start } from "./server3.mjs"; import { createRequire } from "node:module"; const require = createRequire("/x/"); const { chromium } = require("playwright");
import fs from "node:fs"; import { isDeepStrictEqual as same } from "node:util";
import { seed as seedData, freshDesk } from "./app/seed.js"; import * as X from "./expect.js"; import en from "./app/locale-en.js"; import de from "./app/locale-de.js";
const texts = { en, de }, PARTS = ["customers", "products", "docs", "board", "desk"];
const SEED = +process.argv[2] || 1, STEPS = +process.argv[3] || 300, LIVE = process.argv[4] === "live", TABS = +(process.argv[5] ?? 2), VERB = process.env.V;
let r = SEED * 2654435761 >>> 0; const rnd = n => { r = (r + 0x6d2b79f5) | 0; let t = Math.imul(r ^ (r >>> 15), 1 | r); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) % n; };
const pick = a => a[rnd(a.length)], clone = v => structuredClone(v);
const port = 8110 + (process.pid % 800), file = `/tmp/claude-0/s/136392346579/scratchpad/seven/night20/y1/room-${process.pid}.jsonl`, srv = await start(port, { file }), url = `http://localhost:${port}/${LIVE ? "?live" : ""}`;
const browser = await chromium.launch(); const problems = [], log = [];
const S = { shop: clone(seedData()), settings: { locale: "en", currency: "EUR", perPage: 5, theme: "light", showNet: true, defaultTax: 19, company: { name: "Squirrel & Duck", vat: "" }, tags: ["vip", "rush", "export"] } };
S.settings2 = LIVE ? clone(S.settings) : null; // in live mode each person has own settings
let saved = false; const ctx0 = await browser.newContext({ viewport: { width: 1200, height: 900 } });
const freshTab = name => ({ name, view: { customers: { q: "", selected: [] }, products: { q: "", selected: [] }, docs: { q: "", selected: [] } }, drafts: { customers: {}, comment: "" }, steps: [], lost: new Set(), cur: 0, tried: false, transfer: "", typing: null });
const tabs = [];
async function openTab(name) {
  const ctx = name === "C" ? await browser.newContext({ viewport: { width: 1200, height: 900 } }) : ctx0;
  if (LIVE) await ctx.addCookies([{ name: "tab", value: name === "C" ? "C" : "AB", url: `http://localhost:${port}` }]); const t = freshTab(name); t.page = await ctx.newPage(); t.ctx = ctx; t.settings = name === "C" ? clone(S.settings) : S.settings; t.group = name === "C" ? "C" : "AB";
  await t.page.addInitScript(name => { let n = +(sessionStorage.__n ?? 0); window.__ids = []; crypto.randomUUID = () => { const id = `${name}${++n}`; sessionStorage.__n = n; window.__ids.push(id); return id; }; }, name);
  t.page.on("console", m => { if (m.type() === "error" || m.type() === "warning") { const x = m.text().slice(0, 500); if (!/404|favicon|WebSocket/.test(x)) fail(t, `console: ${x}`); } });
  t.page.on("pageerror", e => fail(t, `pageerror: ${e.message} ${e.stack?.split("\n").slice(0, 4).join(" | ")}`));
  await t.page.goto(url + "#/"); await ready(t);
  tabs.push(t); reset(t); return t;
}
async function ready(t) { await t.page.waitForFunction(() => window.app && document.querySelector("main"), null, { timeout: 8000 }); await t.page.evaluate(async () => { window.X = await import("/expect.js"); }); if (LIVE && S.cut?.who !== t.group) await t.page.waitForFunction(() => app.server.open && app.shop.docs.length, null, { timeout: 15000 }); }
const reset = t => { t.steps = []; t.lost = new Set(); S.prev = clone(S.shop); t.cur = 0; t.typing = null; };
function fail(t, text) { const line = `seed ${SEED} step ${step} ${t?.name}: ${text}`; if (problems.length < 12) { problems.push(line); console.log(line, "\n   after", log.slice(-5).join("\n         ")); } }
let step = 0;
// ---- undo as a chain of states, three-way merge for what others did
const ids = l => Array.isArray(l) && l.length && l.every(x => x && typeof x === "object" && x.id);
function merge(base, mine, theirs) {
  if (same(base, mine)) return theirs; if (same(base, theirs)) return mine;
  if (Array.isArray(base) || Array.isArray(mine) || Array.isArray(theirs)) {
    if (![base, mine, theirs].every(Array.isArray) || !(ids(base) || ids(mine) || ids(theirs))) { S.fuzzy = true; return theirs; }
    const B = new Map(base.map(x => [x.id, x])), T = new Map(theirs.map(x => [x.id, x])), M = new Map(mine.map(x => [x.id, x]));
    const bo = base.map(x => x.id), mo = mine.map(x => x.id), to = theirs.map(x => x.id);
    const keep = id => M.has(id) ? T.has(id) || !B.has(id) : T.has(id) && !B.has(id);
    const val = id => !M.has(id) ? T.get(id) : !T.has(id) ? M.get(id) : !B.has(id) ? T.get(id) : merge(B.get(id), M.get(id), T.get(id));
    const only = (l, m) => l.filter(x => m.has(x)); let order;
    const mineMoved = !same(only(bo, M), only(mo, B)), hisMoved = !same(only(bo, T), only(to, B)), mineNew = mo.some(x => !B.has(x)), hisNew = to.some(x => !B.has(x)) || bo.some(x => !T.has(x));
    const put = (into, from, has) => from.forEach((id, i) => { if (!into.includes(id)) { let j = i - 1; while (j >= 0 && !into.includes(from[j])) j--; into.splice(into.indexOf(from[j]) + 1, 0, id); } });
    if (!mineMoved) { order = [...to]; put(order, mo); if (mineNew && (hisMoved || hisNew)) S.fuzzy = true; }
    else { if (hisMoved || hisNew) S.fuzzy = true; order = [...mo]; put(order, to); }
    return order.filter(keep).map(val);
  }
  if (base && mine && theirs && typeof base === "object" && typeof mine === "object" && typeof theirs === "object") { const o = {}; for (const k of new Set([...Object.keys(theirs), ...Object.keys(mine)])) { const v = merge(base[k], mine[k], theirs[k]); if (v !== undefined) o[k] = v; } return o; }
  if (base !== undefined && mine === undefined) { S.taken = true; return undefined; } // taking back an addition removes it, with what others did in it
  return theirs;
}
// A step keeps what was before and after it. What others did since is merged when it is taken back.
function committed(t, typingKey = null) { // S.shop is what it is after an own change in t
  if (same(S.prev, S.shop)) return false; saved = true; lostFor(t, S.prev);
  t.steps.length = t.cur; t.steps.push({ before: S.prev, after: clone(S.shop) }); t.cur++; if (t.steps.length > 50) { t.steps.shift(); t.cur--; }
  S.prev = clone(S.shop); t.typing = typingKey; return true;
}
function extended(t) { const st = t.steps[t.cur - 1]; st.before = clone(merge(st.after, st.before, S.prev)); st.after = clone(S.shop); S.prev = clone(S.shop); }
function travel(t, undo) { const now = S.shop; S.fuzzy = false;
  // A step that undo passed over, as others had taken it back, has nothing to do for redo either
  do { const st = t.steps[undo ? --t.cur : t.cur++]; if (st.loose) S.fuzzy = true; S.taken = false; if (st.dead) { S.fuzzy = true; S.shop = clone(now); continue; } S.shop = clone(undo ? merge(st.after, st.before, now) : merge(st.before, st.after, now)); st.dead = same(S.shop, now); if (S.taken) st.loose = true; } while ((undo ? t.cur > 0 : t.cur < t.steps.length) && same(S.shop, now));
  if (t.lost.size) S.fuzzy = true; lostFor(t, now); S.prev = clone(S.shop); t.typing = null; }
const idsIn = (v, out = new Set()) => { if (v && typeof v === "object") { if (v.id) out.add(v.id); for (const k in v) idsIn(v[k], out); } return out; };
// With jods/persist, a row that another tab deleted and brought back is a new object: steps about it are lost (the FAQ says so)
function lostFor(t, was) { if (was.desk.grid.length > S.shop.desk.grid.length) for (const o of tabs) if (o !== t) o.lost.add("grid"); if (LIVE) return; const a = idsIn(was), b = idsIn(S.shop); for (const id of a) if (!b.has(id)) for (const o of tabs) if (o !== t) o.lost.add(id); }
const model = t => ({ shop: S.shop, settings: t.settings, drafts: t.drafts, view: t.view, tried: t.tried, transfer: t.transfer, loc: t.loc, live: LIVE, saved, loose: tabs.length > 1, pending: t.pending, hist: [t.cur, t.steps.length] });
async function check(t, what) {
  const M = model(t); let d, n = 0; const until = Date.now() + (LIVE ? 2500 : 900);
  do { d = await t.page.evaluate(async ([M, texts]) => { try { return window.X.compare(M, texts); } catch (e) { return [`checker: ${e.stack.slice(0, 300)}`]; } }, [M, texts]); if (d.length) await t.page.waitForTimeout(n++ < 5 ? 5 : 50); } while (d.length && Date.now() < until);
  if (d.length && S.fuzzy && d.every(x => /^(json|store|disk|page|totals)/.test(x))) return "fuzzy";
  if (d.length) { fail(t, `${what}\n   ${d.join("\n   ")}`); return "bad"; } return "";
}
// ---- hands
const P = t => t.page;
const el = (t, sel) => P(t).locator(sel).first();
async function click(t, sel) { if (rnd(3)) return P(t).evaluate(s => { const e = document.querySelector(s); if (!e) throw new Error("no " + s); e.focus?.(); e.click(); }, sel); await el(t, sel).click({ timeout: 3000 }); }
const sinks = async t => (await P(t).evaluate(() => window.__ids.splice(0)));
async function choose(t, sel, values) { await P(t).evaluate(([s, v]) => { const e = document.querySelector(s); for (const o of e.options) o.selected = v.includes(o.value); e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); }, [sel, values]); }
const words = ["oak", "x", "Ä ß", "<b>&amp;", "12", "fir tree", "ö", "ab cd"];
// Types into a field. set(value) changes the model. In the middle, somebody else may do something.
async function type(t, sel, get, set, { key, inShop = true, chars = pick(words), other = true } = {}) {
  if (inShop && t.cur > 46) return;
  await P(t).evaluate(s => { const e = document.querySelector(s); if (!e) throw new Error("no " + s); e.focus(); window.__field = e; }, sel);
  let value = String(get()), caret; const mode = rnd(5); let replace = 0;
  if (mode === 0) { await P(t).keyboard.press("Home"); if (value.includes("\n")) { caret = value.lastIndexOf("\n") + 1; } else caret = 0; await P(t).evaluate(() => { try { window.__field.setSelectionRange(0, 0); } catch {} }); caret = 0; }
  else if (mode === 1) { await P(t).keyboard.press("Control+a"); replace = value.length; caret = 0; }
  else { await P(t).evaluate(() => { const e = window.__field; try { e.setSelectionRange(e.value.length, e.value.length); } catch {} }); caret = value.length; }
  const fuzzKey = `${key}`; const base = t.cur; let first = true, merged = !inShop;
  const bytes = [...chars]; const half = other && !S.busy && rnd(2) ? 1 + rnd(bytes.length) : -1; log.push(`   typing ${JSON.stringify(chars)} mode ${mode} in ${sel} half ${half}`);
  const keys = bytes.map(c => [c]); if (rnd(4) === 0) keys.push(["Backspace"]);
  for (let i = 0; i < keys.length; i++) {
    if (i === half && tabs.length > 1 && !S.cut) { const o = pick(tabs.filter(x => x !== t && (!S.busySettings || x.group !== t.group))); S.busy = { sel, key, tab: t }; await one(o, true); S.busy = null; if (!(await settle(t))) return; 
      const f = await P(t).evaluate(() => { const e = window.__field; let c = null; try { c = e.selectionStart; } catch {} return [document.activeElement === e, e.isConnected, e.value, c]; });
      if (!f[0] || !f[1] || f[2] !== value || (f[3] != null && f[3] !== caret)) { fail(t, `lost while typing in ${sel}: has focus ${f[0]}, in page ${f[1]}, text ${JSON.stringify(f[2])} should be ${JSON.stringify(value)}, caret ${f[3]} should be ${caret}`); return; } }
    const k = keys[i][0];
    if (k === "Backspace") { if (replace) { value = value.slice(replace); replace = 0; } else if (caret) { value = value.slice(0, caret - 1) + value.slice(caret); caret--; } else continue; await P(t).keyboard.press("Backspace"); }
    else { value = value.slice(0, caret) + k + value.slice(caret + replace); replace = 0; caret += k.length; await P(t).keyboard.type(k); }
    set(value);
    if (inShop) { const at = await P(t).evaluate(() => app.shopHistory.currentIndex + "/" + app.shopHistory.length);
      const changed = !same(S.prev, S.shop); if (!changed) continue;
      const before = `${t.cur}/${t.steps.length}`; if (at === before && !(t.cur >= 50)) { if (first && t.typing !== key) { fail(t, `typing made no step in ${sel}, steps ${at}`); } extended(t); } else { if (!first && k !== "Backspace" && keys[i - 1]?.[0] !== "Backspace" && half !== i) fail(t, `new step in the middle of typing ${sel}: ${before} -> ${at}`); committed(t, key); } first = false; t.typing = key; saved = true; }
  }
  return value;
}
async function settle(t) { const c = await check(t, log.at(-1)); if (c === "bad") return false; if (c === "fuzzy") await adopt(t); return true; }
async function adopt(t) { // only the order of a list, or a conflict, which the docs leave open
  const shop = JSON.parse(await P(t).evaluate(p => { const j = app.json(app.shop); return JSON.stringify(Object.fromEntries(p.map(k => [k, j[k]]))); }, PARTS));
  if (VERB) { const o = l => l.map(x => x.id).join(" "); for (const p of PARTS) if (p !== "desk") if (o(S.shop[p]) !== o(shop[p])) console.log(`      order of ${p}\n        model ${o(S.shop[p])}\n        page  ${o(shop[p])}`); for (let i = 0; i < S.shop.board.length; i++) if (o(S.shop.board[i].cards) !== o(shop.board[i]?.cards ?? [])) console.log(`      cards ${i}\n        model ${o(S.shop.board[i].cards)}\n        page  ${o(shop.board[i].cards)}`); }
  const flat = s => JSON.stringify(Object.fromEntries(PARTS.map(p => [p, p === "desk" ? s[p] : [...s[p]].sort((a, b) => (a.id > b.id ? 1 : -1)).map(x => x.cards ? { ...x, cards: [...x.cards].sort((a, b) => (a.id > b.id ? 1 : -1)).map(c => ({ ...c, subs: [...c.subs].sort((a, b) => (a.id > b.id ? 1 : -1)) })) } : x.lines ? { ...x, lines: [...x.lines].sort((a, b) => (a.id > b.id ? 1 : -1)) } : x)])));
  const a = JSON.parse(flat(S.shop)), b = JSON.parse(flat(shop)); const d = X.diff(a, b); if (d.length) { S.content = (S.content || 0) + 1; if (VERB) console.log(`      CONTENT differs after a conflict: ${d.join("\n   ")}`); }
  S.fuzzy = false; S.adopted = (S.adopted || 0) + 1; S.shop = shop; for (const o of S.cut ? tabs.filter(x => x.group === t.group) : tabs) { o.steps = []; o.lost = new Set(); o.cur = 0; S.prev = clone(shop); await P(o).evaluate(() => app.shopHistory.clear()); } for (const o of S.cut ? tabs.filter(x => x.group === t.group) : tabs) await check(o, "after adopting an order");
}
const mv = (from, id, to, before) => { const i = from.findIndex(x => x.id === id); if (i < 0 || id === before) return; const [x] = from.splice(i, 1); const j = before ? to.findIndex(x => x.id === before) : to.length; to.splice(j < 0 ? to.length : j, 0, x); };
const moveBy = (l, id, by) => { const i = l.findIndex(x => x.id === id), j = i + by; if (j < 0 || j >= l.length) return; const [x] = l.splice(i, 1); l.splice(j, 0, x); };
const ask = async (t, yes) => { await P(t).waitForFunction(() => document.querySelector("dialog[open]")); await click(t, yes ? "#ask-yes" : "#ask-no"); await P(t).waitForFunction(() => !document.querySelector("dialog[open]")); };
const removeMany = (t, part, list) => { S.shop[part] = S.shop[part].filter(x => !list.includes(x.id)); if (part === "customers") for (const d of S.shop.docs) if (list.includes(d.customerId)) d.customerId = ""; t.view[part].selected = []; };
function pickIn(t, part, id) { const s = t.view[part].selected; if (s.includes(id)) t.view[part].selected = s.filter(x => x !== id); else s.push(id); }
const next = () => 1 + Math.max(0, ...S.shop.docs.map(d => d.number));
const q = id => `[data-id="${id}"]`;
const num = s => s === "" || s === "-" ? "" : Number(s);

// ---- what people do on each page. Each gives [name, run]. `calm`: does not go elsewhere, and leaves the field of the other one alone
function deeds(t) {
  const M = model(t), { shop } = S, L = t.loc, out = [], add = (w, name, run) => { for (let i = 0; i < w; i++) out.push([name, run]); };
  const V = t.view;
  const typeQ = part => add(1, `search ${part}`, () => type(t, "input.q", () => V[part].q, v => V[part].q = v, { inShop: false, chars: pick(["a", "in", "1", "zz", " o"]) }));
  const clearQ = part => V[part].q && add(3, `clear search ${part}`, async () => { await P(t).fill("input.q", ""); V[part].q = ""; });
  if (L.page === "customers" && !L.id) {
    const { rows, all } = X.custRows(M), s = V.customers.selected;
    typeQ("customers"); clearQ("customers");
    if (rows.length) { add(3, "pick customer", async () => { const c = pick(rows); await click(t, `${q(c.id)} .pick`); pickIn(t, "customers", c.id); }); add(2, "open customer", async () => { const c = pick(rows); await click(t, `${q(c.id)} a`); await hash(t); }); }
    add(1, "pick all customers", async () => { const on = all.length > 0 && all.every(c => s.includes(c.id)); await click(t, "input.all"); V.customers.selected = on ? [] : all.map(c => c.id); });
    add(1, "new customer", async () => { await click(t, "a.new"); await hash(t); });
    add(2, "sort customers", async () => { await click(t, `thead th:nth-child(${2 + rnd(5)}) sort-head a`); await hash(t); });
    if (X.custRows(M).pages > 1) add(2, "page", async () => { await click(t, `page-bar a:nth-child(${1 + rnd(X.custRows(M).pages)})`); await hash(t); });
    if (s.length) { add(3, "bulk status", async () => { const st = pick(["lead", "active", "gone"]); await click(t, `.set-${st}`); for (const c of shop.customers) if (s.includes(c.id)) c.status = st; });
      add(1, "bulk remove customers", async () => { await click(t, ".bulk-remove"); const yes = rnd(2); await ask(t, yes); if (yes) removeMany(t, "customers", [...s]); }); }
  } else if (L.page === "customers") {
    const own = L.id === "new" ? X.fresh() : shop.customers.find(c => c.id === L.id); if (!own && !t.drafts.customers[L.id]) return out;
    const shown = t.drafts.customers[L.id] ?? own; const set = (k, v) => { t.drafts.customers[L.id] ??= clone(own ?? X.fresh()); t.drafts.customers[L.id][k] = v; };
    for (const k of ["name", "email", "city", "note"]) add(k === "name" ? 2 : 1, `customer ${k}`, () => type(t, `[name=${k}]`, () => (t.drafts.customers[L.id] ?? own ?? X.fresh())[k], v => set(k, v), { inShop: false, chars: k === "email" ? pick(["a@b.co", "x", "@"]) : pick(words) }));
    add(1, "customer since", async () => { const v = pick(["2024-02-29", "2021-12-31", ""]); await P(t).fill("[name=since]", v); set("since", v); });
    add(1, "customer limit", async () => { const v = pick(["5", "-3", "2500", "", "15"]); await P(t).fill("[name=limit]", v); set("limit", num(v)); });
    add(1, "customer status", async () => { const v = pick(["lead", "active", "gone"]); await choose(t, "[name=status]", [v]); set("status", v); });
    add(1, "customer tags", async () => { const v = t.settings.tags.filter(() => rnd(2)); await choose(t, "[name=tags]", v); set("tags", v); });
    add(1, "customer news", async () => { await click(t, "[name=news]"); set("news", !shown.news); });
    add(1, "customer contact", async () => { const w = pick(["email", "phone", "post"]); await click(t, `[name=contact][value=${w}]`); if (w !== shown.contact) set("contact", w); });
    add(1, "customer file", async () => { await el(t, "[name=file]").setInputFiles({ name: `f${rnd(3)}.txt`, mimeType: "text/plain", buffer: Buffer.from("hi") }); set("file", await P(t).evaluate(() => document.querySelector("[name=file]").files[0].name)); });
    add(3, "save customer", async () => { await click(t, ".save"); const c = t.drafts.customers[L.id] ?? own; t.tried = true; if (Object.values(X.errorsOf(c)).some(Boolean)) return; const made = await sinks(t); const draft = t.drafts.customers[L.id];
      if (draft) { if (L.id === "new") shop.customers.push({ ...clone(draft), id: made[0] }); else Object.assign(shop.customers.find(c => c.id === L.id) ?? {}, clone(draft)); delete t.drafts.customers[L.id]; } await hash(t); });
    if (t.drafts.customers[L.id]) add(1, "cancel customer", async () => { await click(t, ".cancel"); delete t.drafts.customers[L.id]; t.tried = false; });
    if (L.id !== "new" && own) { add(1, "remove customer", async () => { await click(t, "form .remove"); const yes = rnd(2); await ask(t, yes); if (yes) { removeMany(t, "customers", [L.id]); delete t.drafts.customers[L.id]; await hash(t); } }); if (shop.docs.some(d => d.customerId === L.id)) add(1, "open paper", async () => { await click(t, ".papers a"); await hash(t); }); }
  } else if (L.page === "products") {
    const { rows, all, pages } = X.prodRows(M), s = V.products.selected; typeQ("products"); clearQ("products");
    add(1, "add product", async () => { await click(t, "button.add"); const [id] = await sinks(t); shop.products.unshift({ id, name: "", price: 0, tax: t.settings.defaultTax, active: true, group: "goods", stock: 0 }); V.products.q = ""; });
    add(1, "sort now", async () => { await click(t, ".sort-now"); const order = await P(t).evaluate(n => n.map((x, i) => [x, i]).sort((a, b) => a[0].localeCompare(b[0]) || a[1] - b[1]).map(x => x[1]), shop.products.map(p => p.name)); S.shop.products = order.map(i => shop.products[i]); });
    add(1, "reverse", async () => { await click(t, ".reverse"); shop.products.reverse(); });
    add(1, "sort products", async () => { await click(t, `thead th:nth-child(${2 + rnd(4)}) sort-head a`); await hash(t); });
    if (pages > 1) add(2, "page", async () => { await click(t, `page-bar a:nth-child(${1 + rnd(Math.min(12, pages))})`); await hash(t); });
    if (rows.length) { const p = pick(rows), R = q(p.id), P1 = () => S.shop.products.find(x => x.id === p.id);
      if (!V.products.q && (pages === 1 || M.loc.query.sort !== "name")) add(3, "product name", () => type(t, `${R} .name`, () => p.name, v => P1().name = v, { key: `${p.id}name` }));
      add(2, "product price", async () => { const v = pick(["3.5", "10", "0.99", "", "-1"]); if ((Number(v) || 0) === p.price) return; await P(t).fill(`${R} .price`, v); await P(t).evaluate(() => document.activeElement.blur()); p.price = Number(v) || 0; });
      add(1, "product tax", async () => { const v = pick([0, 7, 19]); await choose(t, `${R} .tax`, [String(v)]); p.tax = v; }); add(1, "product group", async () => { const v = pick(["goods", "service"]); await choose(t, `${R} .group`, [v]); p.group = v; });
      add(1, "product active", async () => { await click(t, `${R} .active`); p.active = !p.active; }); add(1, "more", async () => { await click(t, `${R} .more`); p.stock++; }); if (p.stock > 0) add(1, "less", async () => { await click(t, `${R} .less`); p.stock--; });
      add(1, "product up", async () => { await click(t, `${R} .up`); moveBy(shop.products, p.id, -1); }); add(1, "product down", async () => { await click(t, `${R} .down`); moveBy(shop.products, p.id, 1); });
      add(1, "product x", async () => { await click(t, `${R} .x`); shop.products.splice(shop.products.indexOf(p), 1); }); add(2, "pick product", async () => { await click(t, `${R} .pick`); pickIn(t, "products", p.id); }); }
    if (s.length) { add(1, "bulk off", async () => { await click(t, ".off"); for (const p of shop.products) if (s.includes(p.id)) p.active = false; }); add(1, "dearer", async () => { await click(t, ".dearer"); for (const p of shop.products) if (s.includes(p.id)) p.price = Math.round(p.price * 110) / 100; }); add(1, "bulk remove products", async () => { await click(t, ".bulk-remove"); removeMany(t, "products", [...s]); }); }
  } else if (L.page === "docs" && !L.id) {
    const rows = X.docRows(M); typeQ("docs"); clearQ("docs");
    const k = pick(["quote", "invoice"]); add(2, "add paper", async () => { const number = next(); await click(t, `.add-${k}`); const [id] = await sinks(t); shop.docs.unshift({ id, kind: k, number, customerId: "", date: new Date().toISOString().slice(0, 10), due: "", status: "draft", tags: [], note: "", file: "", rush: false, lines: [] }); await hash(t); });
    add(2, "tab", async () => { await P(t).evaluate(i => document.querySelectorAll("x-tab")[i].shadowRoot.querySelector("a").click(), rnd(3)); await hash(t); });
    if (rows.length) { add(5, "open paper", async () => { await click(t, `${q(pick(rows).id)} a`); await hash(t); }); add(1, "pick paper", async () => { const d = pick(rows); await click(t, `${q(d.id)} .pick`); pickIn(t, "docs", d.id); }); }
  } else if (L.page === "docs") {
    const d = shop.docs.find(x => x.id === L.id); if (!d) return out; const D = () => S.shop.docs.find(x => x.id === L.id);
    add(1, "paper customer", async () => { const v = pick(["", ...shop.customers.map(c => c.id)]); await choose(t, ".customer", [v]); d.customerId = v; });
    add(1, "paper date", async () => { const v = pick(["2026-02-28", "2026-12-24", ""]); await P(t).fill(".date", v); await P(t).evaluate(() => document.activeElement.blur()); d.date = v; });
    add(1, "paper status", async () => { const v = pick(["draft", "sent", "paid"]); await click(t, `fieldset.status [value=${v}]`); d.status = v; }); add(1, "paper tags", async () => { const v = t.settings.tags.filter(() => rnd(2)); await choose(t, ".tags", v); d.tags = v; });
    add(1, "paper rush", async () => { await click(t, ".rush"); d.rush = !d.rush; }); add(3, "paper note", () => type(t, ".note", () => d.note, v => D().note = v, { key: `${d.id}note` }));
    add(3, "add line", async () => { await click(t, ".add-line"); const [id] = await sinks(t); d.lines.push({ id, productId: "", text: "", qty: 1, price: 0, tax: t.settings.defaultTax, discount: 0 }); });
    add(1, "copy paper", async () => { const number = next(); await click(t, ".copy"); const made = await sinks(t); shop.docs.push({ ...clone(d), id: made[0], number, lines: d.lines.map((l, i) => ({ ...l, id: made[i + 1] })) }); await hash(t); });
    if (d.kind === "quote") add(1, "make invoice", async () => { const number = next(); await click(t, ".to-invoice"); const made = await sinks(t); shop.docs.push({ ...clone(d), id: made[0], number, kind: "invoice", status: "draft", lines: d.lines.map((l, i) => ({ ...l, id: made[i + 1] })) }); await hash(t); });
    add(1, "remove paper", async () => { await click(t, "doc-editor > .remove"); const yes = rnd(3) === 0; await ask(t, yes); if (yes) { shop.docs.splice(shop.docs.indexOf(d), 1); await hash(t); } });
    if (d.lines.length) { const l = pick(d.lines), R = q(l.id), i = d.lines.indexOf(l), L1 = () => D().lines.find(x => x.id === l.id);
      add(3, "line product", async () => { const ps = shop.products.filter(p => p.active || p.id === l.productId); const p = pick([null, ...ps]); await choose(t, `${R} .product`, [p?.id ?? ""]); l.productId = p?.id ?? ""; if (p) Object.assign(l, { text: p.name, price: p.price, tax: p.tax }); });
      add(3, "line text", () => type(t, `${R} .text`, () => l.text, v => L1().text = v, { key: `${l.id}text` }));
      for (const k of ["qty", "price", "price"]) { const v = pick(["1.05", "0.5", "-5", "-0.5", "10.50", "2.00"]); if (!S.busy && t.cur < 44) add(1, `type line ${k}`, async () => { const o = tabs.find(x => x !== t), at = rnd(v.length * 2), key = `${l.id}${k}`; log.push(`   typing ${v} in ${k} at ${at}`); await P(t).evaluate(s => { const e = document.querySelector(s); e.focus(); e.select(); window.__field = e; }, `${R} .${k}`); await P(t).keyboard.press("Delete");
        L1()[k] = ""; const again = async i => { const same0 = same(S.prev, S.shop); if (same0) return; const was = t.cur, is = await P(t).evaluate(() => app.shopHistory.currentIndex); if (is === was && t.typing === key) extended(t); else committed(t, key); }; await again();
        for (let i = 0; i < v.length; i++) { if (o && i === at && !S.cut) { S.busy = { key, tab: t }; await one(o, true); S.busy = null; if (!L1()) return; } await P(t).keyboard.type(v[i]); const part = v.slice(0, i + 1); L1()[k] = part === "-" ? "" : Number(part) + 0; await again(); }
        const f = await P(t).evaluate(() => [window.__field.value, document.activeElement === window.__field, window.__field.isConnected]); if (Number(f[0]) !== Number(v) || !f[1] || !f[2]) fail(t, `typed ${v}, field has ${f}`); await P(t).evaluate(() => document.activeElement.blur()); t.numbers = true; }); }
      for (const k of ["qty", "price"]) add(1, `line ${k}`, async () => { const v = pick(["3", "12", "0.5", "", "7"]); await P(t).fill(`${R} .${k}`, v); l[k] = num(v); return `typed ${l.id}${k}`; });
      add(1, "line tax", async () => { const v = pick([0, 7, 19]); await choose(t, `${R} .tax`, [String(v)]); l.tax = v; }); add(1, "line discount", async () => { const v = pick([0, 5, 50]); await P(t).evaluate(([s, v]) => { const e = document.querySelector(s); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); }, [`${R} .discount`, v]); l.discount = v; });
      if (i > 0) add(2, "line up", async () => { await click(t, `${R} .up`); moveBy(d.lines, l.id, -1); }); if (i < d.lines.length - 1) add(2, "line down", async () => { await click(t, `${R} .down`); moveBy(d.lines, l.id, 1); }); add(1, "line x", async () => { await click(t, `${R} .x`); d.lines.splice(i, 1); }); }
  } else if (L.page === "board") {
    add(1, "add section", async () => { const name = `List ${shop.board.length + 1}`; await click(t, ".add-section"); const [id] = await sinks(t); shop.board.push({ id, name, open: true, cards: [] }); });
    const s = pick(shop.board); if (!s) return out; const R = q(s.id), si = shop.board.indexOf(s), S1 = () => S.shop.board.find(x => x.id === s.id);
    add(2, "section name", () => type(t, `${R} .section-name`, () => s.name, v => S1().name = v, { key: `${s.id}name` })); add(1, "fold section", async () => { await click(t, `${R} .open`); s.open = !s.open; }); add(1, "section left", async () => { await click(t, `${R} .left`); moveBy(shop.board, s.id, -1); });
    const drag = async (from, to) => P(t).evaluate(([a, b]) => { const A = document.querySelector(a), B = document.querySelector(b); if (!A || !B) throw new Error(`no ${a} ${b}`); const dataTransfer = new DataTransfer(), go = (e, type) => e.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer })); go(A, "dragstart"); if (!go(B, "dragover")) go(B, "drop"); go(A, "dragend"); }, [from, to]);
    if (s.open) { add(2, "new card", async () => { await P(t).fill(`${R} .new-card input`, "Card new"); await el(t, `${R} .new-card input`).press("Enter"); const [id] = await sinks(t); s.cards.push({ id, text: "Card new", done: false, subs: [] }); });
      if (!S.busy) add(2, "slow new card", async () => { let text = ""; const sel = `${R} .new-card input`; await P(t).evaluate(s => { const e = document.querySelector(s); e.value = ""; }, sel); await type(t, sel, () => text, v => { text = v; }, { inShop: false, key: `${s.id}new` }); if (problems.length) return; if (!S1()?.open) return; await el(t, sel).press("Enter"); if (!text.trim()) return; const [id] = await sinks(t); S1().cards.push({ id, text: text.trim(), done: false, subs: [] }); });
      if (!S.busy && s.cards.length) add(2, "slow step", async () => { const c0 = pick(s.cards), sel = `${q(c0.id)} .sub-text`; let text = ""; if (!(await P(t).evaluate(s => !!document.querySelector(s), sel))) await click(t, `${q(c0.id)} .more`); await P(t).fill(sel, ""); await type(t, sel, () => text, v => { text = v; }, { inShop: false, key: `${c0.id}sub` }); if (problems.length) return; await el(t, sel).press("Enter"); if (!text.trim()) return; const [id] = await sinks(t); S.shop.board.flatMap(x => x.cards).find(x => x.id === c0.id).subs.push({ id, text: text.trim(), done: false }); });
      if (s.cards.length) { const c = pick(s.cards), C = q(c.id), nx = shop.board[si + 1], C1 = () => S.shop.board.flatMap(x => x.cards).find(x => x.id === c.id); add(1, "card done", async () => { await click(t, `${C} .done`); c.done = !c.done; }); add(3, "card text", () => type(t, `${C} .text`, () => c.text, v => C1().text = v, { key: `${c.id}text` }));
        add(1, "card up", async () => { await click(t, `${C} .up`); moveBy(s.cards, c.id, -1); }); if (nx) add(2, "card right", async () => { await click(t, `${C} .right`); mv(s.cards, c.id, nx.cards); if (nx.open) { const ok = await P(t).evaluate(([c, last]) => last || document.activeElement === document.querySelector(c), [`${C} .right`, !shop.board[si + 2]]); if (!ok) fail(t, `focus after card right is lost`); } }); add(1, "card x", async () => { await click(t, `${C} .x`); s.cards = s.cards.filter(x => x !== c); });
        add(1, "add sub", async () => { const open = await P(t).evaluate(c => !!document.querySelector(`${c} .sub-text`), C); if (!open) await click(t, `${C} .more`); await P(t).fill(`${C} .sub-text`, "Step new"); await el(t, `${C} .sub-text`).press("Enter"); const [id] = await sinks(t); c.subs.push({ id, text: "Step new", done: false }); });
        const os = pick(shop.board.filter(x => x.open)), oc = os.cards.length && rnd(2) ? pick(os.cards) : null; add(4, "drag card", async () => { await drag(`${C} .card`, oc ? `${q(oc.id)} .card` : `${q(os.id)} .cards`); mv(s.cards, c.id, os.cards, oc?.id); });
        if (c.subs.length) { const u = pick(c.subs); add(1, "sub done", async () => { await click(t, `${q(u.id)} input`); u.done = !u.done; }); const tc = pick(shop.board.filter(x => x.open).flatMap(x => x.cards)), tu = tc.subs.length && rnd(2) ? pick(tc.subs) : null; add(4, "drag sub", async () => { await drag(q(u.id), tu ? q(tu.id) : `${q(tc.id)} .subs`); mv(c.subs, u.id, tc.subs, tu?.id); }); } } }
  } else if (L.page === "desk") {
    const k = shop.desk, K = () => S.shop.desk; const typedNumber = (sel, get, set, key) => async () => { const v = pick(["3", "12", "", "40"]); await P(t).fill(sel, v); set(v === "" ? 0 : Number(v)); return `typed ${key}`; };
    add(1, "fresh desk", async () => { await click(t, ".fresh"); Object.assign(k, freshDesk()); }); add(2, "swap panels", async () => { const i = rnd(k.order.length - 1); await P(t).evaluate(i => document.querySelectorAll(".swap")[i].click(), i); [k.order[i], k.order[i + 1]] = [k.order[i + 1], k.order[i]]; });
    add(2, "add month", async () => { const n = `M${1 + Math.max(0, ...Object.keys(k.budget).map(n => +n.slice(1)))}`; await click(t, ".add-month"); k.budget[n] = { plan: 10, real: 0 }; });
    const ms = Object.keys(k.budget); if (ms.length) { const m = pick(ms), R = `[data-month="${m}"]`, b = k.budget[m]; for (const f of ["plan", "real"]) { const v = pick(["3", "12", "40"]); if (String(b[f]) !== v) add(1, `budget ${f}`, async () => { await P(t).fill(`${R} input.${f}`, v); b[f] = Number(v); return `typed ${m}${f}`; }); }
      if ("hint" in b) { add(2, "month hint", () => type(t, `${R} input.hint`, () => b.hint, v => K().budget[m].hint = v, { key: `${m}hint` })); add(1, "no hint", async () => { await click(t, `${R} .no-hint`); delete b.hint; }); } else add(2, "make hint", async () => { await click(t, `${R} button.hint`); b.hint = "!"; }); add(1, "month x", async () => { await click(t, `${R} .x`); delete k.budget[m]; }); }
    const y = rnd(k.grid.length), x = rnd(k.grid[0].length); { const v = pick(["3", "12", "40"]); if (String(k.grid[y][x]) !== v) add(3, "grid cell", async () => { await P(t).fill(`.grid tr:nth-child(${y + 1}) td:nth-child(${x + 1}) input`, v); k.grid[y][x] = Number(v); return `typed g${y}-${x}`; }); }
    if (k.grid.length < 6) add(1, "grid row", async () => { await click(t, "price-grid .row"); k.grid.push(k.grid[0].map(() => 1)); }); if (k.grid[0].length < 6) add(1, "grid col", async () => { await click(t, "price-grid .col"); k.grid.forEach((r, y) => r.push(y)); }); add(1, "grid no col", async () => { await click(t, ".no-col"); k.grid.forEach(r => r.length > 1 && r.pop()); }); add(1, "grid no row", async () => { await click(t, ".no-row"); if (k.grid.length > 1) k.grid.shift(); });
    if (k.grid.every(r => r.length === k.grid[0].length)) add(1, "grid turn", async () => { await click(t, ".turn"); k.grid = k.grid[0].map((_, x) => k.grid.map(r => r[x])); }); add(1, "grid order", async () => { await click(t, "price-grid .order"); k.grid.sort((a, b) => a[0] - b[0]); }); if (k.grid[0][0] < 1e5) add(1, "grid double", async () => { await click(t, ".double"); k.grid = k.grid.map(r => r.map(v => v * 2)); });
    add(3, "flag", async () => { const f = pick(["red", "blue", "green", "x"]); await click(t, `.flag-${f}`); const i = k.flags.indexOf(f); if (i < 0) k.flags.push(f); else k.flags.splice(i, 1); });
    add(3, "add note", async () => { const w = pick(["c1", "c2", "c3"]); await choose(t, "form.note select", [w]); await P(t).fill("form.note input", "Note"); await el(t, "form.note input").press("Enter"); const [id] = await sinks(t); (k.notes[w] ??= []).push({ id, text: "Note" }); });
    const notes = Object.entries(k.notes).flatMap(([w, l]) => l.map(n => [w, n])); if (notes.length) { const [w, n] = pick(notes); add(2, "note of customer", () => type(t, `${q(n.id)} input`, () => n.text, v => K().notes[w].find(z => z.id === n.id).text = v, { key: `${n.id}text` })); add(1, "note x", async () => { await click(t, `${q(n.id)} .x`); k.notes[w] = k.notes[w].filter(z => z !== n); if (!k.notes[w].length) delete k.notes[w]; }); }
    if (!k.plan) add(2, "new plan", async () => { await click(t, ".new-plan"); k.plan = { steps: [] }; }); else { const st = k.plan.steps; add(2, "add step", async () => { await click(t, ".add-step"); const [id] = await sinks(t); st.push({ id, text: `S${st.length + 1}`, after: st.at(-1)?.id ?? null }); }); add(1, "turn steps", async () => { await click(t, ".first-last"); if (st.length > 1) st.push(st.shift()); }); add(1, "no plan", async () => { await click(t, ".no-plan"); k.plan = null; }); if (st.length) add(1, "step after", async () => { const i = rnd(st.length); await click(t, `${q(st[i].id)} .after`); st[i].after = st[i - 1]?.id ?? null; }); }
  } else if (L.page === "settings") {
    const G = t.settings;
    add(2, "save settings", async () => { const v = { company: pick(["Nut Ltd ", "<Duck>", ""]), per: pick(["3", "5", "10"]), cur: pick(["EUR", "USD", "JPY"]) }; await P(t).fill("[name=company]", v.company); await choose(t, "[name=perPage]", [v.per]); await choose(t, "[name=currency]", [v.cur]); await click(t, "[name=showNet]"); if (0) { S.busy = { settings: true }; t.pending = true; await one(tabs.find(x => x !== t), true); S.busy = null; t.pending = false; } await click(t, "form.settings .save"); G.company.name = v.company.trim(); G.perPage = +v.per; G.currency = v.cur; G.showNet = !G.showNet; });
    add(1, "theme", async () => { const i = rnd(2); await P(t).evaluate(i => document.querySelectorAll(".theme input")[i].click(), i); G.theme = ["light", "dark"][i]; });
    add(1, "add tag", async () => { const tag = pick(["new", "blue", "vip"]); await P(t).fill("form.tag input", tag); await el(t, "form.tag input").press("Enter"); if (!G.tags.includes(tag)) G.tags.push(tag); }); if (G.tags.length > 1) add(1, "remove tag", async () => { const i = rnd(G.tags.length); await P(t).evaluate(i => document.querySelectorAll("ul.tags .x")[i].click(), i); G.tags.splice(i, 1); });
    add(2, "export", async () => { await click(t, ".export"); t.transfer = await P(t).evaluate(() => document.querySelector(".transfer textarea").value); if (!same(JSON.parse(t.transfer), Object.fromEntries(PARTS.slice(0, 4).map(p => [p, S.shop[p]])))) fail(t, "export is not the data"); });
    add(2, "import", async () => { const data = clone(S.shop); data.customers = data.customers.slice(rnd(3)).reverse(); for (const c of data.customers) if (!rnd(3)) c.city = pick(["Rom", "Kyiv"]); data.docs.forEach(d => { if (!rnd(4)) d.lines = d.lines.slice(1); }); if (!rnd(3)) data.products = seedData().products; const text = JSON.stringify(data); await P(t).fill(".transfer textarea", text); t.transfer = text; await click(t, ".import"); for (const p of PARTS) if (p !== "desk") S.shop[p] = data[p]; });
  } else add(3, "comment", () => type(t, ".comment", () => t.drafts.comment, v => t.drafts.comment = v, { inShop: false }));
  return out;
}
async function hash(t) { // the address after a click, and what goes with it
  await P(t).waitForTimeout(0); const before = t.loc; t.loc = X.parse(await P(t).evaluate(() => location.hash)); if (before.page !== t.loc.page || before.id !== t.loc.id) { t.tried = false; } if (before.page !== t.loc.page && (t.loc.page !== "settings")) { }
}
const LISTS = new Set(["search", "clear"]);
async function one(t, calm = false) {
  let list = deeds(t);
  if (calm) { // while the other one types: nothing that takes the field away, and not the same field
    const b = S.busy, key = b.key ?? "", bid = key.replace(/(name|note|text|price|qty)$/, "");
    list = list.filter(([n]) => !/remove|import|product x|line x|card x|month x|note x|no hint|no plan|fresh|swap|grid|fold|drag|card right|undo/.test(n) && !(b.settings && /settings|tag|theme/.test(n)) && !/sort now|reverse/.test(n));
    if (bid) { const pair = list; list = pair.filter(([n]) => !/name$|text$|note$|hint|note of|line product|price|product active|bulk|dearer/.test(n)); }
  } else {
    const nav = async (name, go) => list.push([name, async () => { await go(); await hash(t); }]), G = (w, n, f) => { for (let i = 0; i < w; i++) nav(n, f); };
    G(3, "top link", () => click(t, `nav.top a:nth-child(${pick([1, 2, 3, 4, 5, 6, 6, 6, 7])})`)); G(2, "back", () => P(t).evaluate(() => { if (navigation.currentEntry.index > 0) history.back(); }).then(() => P(t).waitForTimeout(60))); G(1, "forward", () => P(t).evaluate(() => history.forward()).then(() => P(t).waitForTimeout(60)));
    G(1, "odd address", () => P(t).evaluate(h => { location.hash = h; }, pick(["#/nowhere", "#/docs/none", "#/customers?page=99", "#/docs?status=sent", "#/customers/c1", "#/products?all=1"])));
    if (t.cur > 0) for (let i = 0; i < 5; i++) list.push(["undo", async () => { await click(t, "#undo"); travel(t, true); return "undo"; }]);
    if (t.cur < t.steps.length) for (let i = 0; i < 4; i++) list.push(["redo", async () => { await click(t, "#redo"); travel(t, false); return "undo"; }]);
    if (!rnd(3)) list.push(["language", async () => { await click(t, "#lang"); t.settings.locale = t.settings.locale === "en" ? "de" : "en"; }]);
    if (!rnd(4)) list.push(["reload", async () => { await P(t).waitForTimeout(LIVE ? 60 : 0); await P(t).reload(); await ready(t); reset(t); t.view = freshTab().view; t.tried = false; t.transfer = ""; if (LIVE) t.drafts = freshTab().drafts; }]);
  }
  if (!list.length) return; const [name, run] = pick(list); log.push(`${step} ${t.name} ${calm ? "(meanwhile) " : ""}${name} at ${JSON.stringify(t.loc)}`); if (VERB) console.log(log.at(-1));
  S.counts ??= {}; S.counts[name] = (S.counts[name] || 0) + 1;
  await sinks(t); const was = problems.length, shot = clone(S.shop);
  try { const kind = await run(); if (kind !== "undo" && problems.length === was) { const key = /^typed (.*)/.exec(kind ?? "")?.[1];
    if (key && t.typing === key && !same(S.prev, S.shop) && await P(t).evaluate(() => app.shopHistory.currentIndex) === t.cur && t.cur < 50) extended(t); else committed(t, key ?? null); } } catch (e) { fail(t, `driver: ${e.message.slice(0, 400)}`); return; }
  if (process.env.V === "2") for (const o of tabs) console.log(`      ${o.name} ${o.cur}/${o.steps.length} ${o === t ? "changed " + X.diff(shot, S.shop).join("; ").replace(/model/g, "").replace(/page/g, "->").slice(0, 700) : ""}`);
  if (problems.length === was) for (const o of S.cut ? tabs.filter(x => x.group === t.group) : tabs) { if (!(await settle(o))) break; }
}
async function cut() {
  const who = pick(["AB", "C"]), base = clone(S.shop), other = who === "C" ? "AB" : "C", kind = pick(["off", "on", "both", "restart"]), ins = g => tabs.filter(t => t.group === g), W = ins(who)[0]; log.push(`${step} CUT ${who}, ${kind} works`); if (VERB) console.log(log.at(-1)); S.counts["cut " + kind] = (S.counts["cut " + kind] || 0) + 1;
  if (kind === "restart") { srv.restart(); for (const t of tabs) await t.page.evaluate(() => dispatchEvent(new Event("online"))); for (const t of tabs) await t.page.waitForFunction(() => app.server.open && !app.server.waiting, null, { timeout: 12000 }); for (const t of tabs) if (!(await settle(t))) return; return; }
  srv.cut(who); for (const t of ins(who)) await t.page.waitForFunction(() => !app.server.open); S.cut = { who, both: kind === "both" }; const fork = new Map([[who, clone(base)], [other, clone(base)]]);
  for (let i = 1 + rnd(7); i-- && !problems.length;) { const t = pick(kind === "off" ? ins(who) : kind === "on" ? ins(other) : tabs); if (S.cut.both) { S.shop = fork.get(t.group); S.prev = clone(S.shop); } await one(t); if (S.cut.both) fork.set(t.group, S.shop); step++; }
  if (rnd(3) === 0) { srv.restart(); log.push("server restarts"); }
  srv.heal(who); if (problems.length) return; const both = S.cut.both; S.cut = null; for (const t of tabs) await t.page.evaluate(() => dispatchEvent(new Event("online"))); for (const t of tabs) await t.page.waitForFunction(() => app.server.open && !app.server.waiting, null, { timeout: 12000 });
  if (!both) { for (const t of tabs) if (!(await settle(t))) return; return; }
  const a = fork.get(who), b = fork.get(other), get = g => P(ins(g)[0]).evaluate(p => { const j = JSON.parse(JSON.stringify(app.shop)); return Object.fromEntries(p.map(k => [k, j[k]])); }, PARTS); let r, r2, sv, until = Date.now() + 4000;
  do { await W.page.waitForTimeout(20); r = await get(who); r2 = await get(other); sv = JSON.parse(JSON.stringify(srv.shop)); } while (!(same(r, r2) && same(r, sv)) && Date.now() < until);
  if (!same(r, r2)) return fail(W, `after the cut the two are different: ${X.diff(r, r2).join("\n  ")}`); if (!same(r, sv)) return fail(W, `after the cut the server is different: ${X.diff(r, sv).join("\n  ")}`);
  const rows = (base, a, b, r, at) => { const M = l => new Map(l.map(x => [x.id, x])), B = M(base), A = M(a), O = M(b), R = M(r); if (R.size !== r.length) fail(W, `twice the same id in ${at}`);
    for (const id of new Set([...B.keys(), ...A.keys(), ...O.keys()])) { const x = B.get(id), p = A.get(id), q = O.get(id), is = R.get(id); const should = x ? p && q : p || q; if (!!should !== !!is) { fail(W, `${at}/${id} ${is ? "is there, and was deleted" : "is lost"}: before ${!!x}, ${who} ${!!p}, ${other} ${!!q}`); continue; } if (!is) continue;
      for (const k of Object.keys(is)) { const o = x?.[k], u = p ? p[k] : undefined, v = q ? q[k] : undefined; if (Array.isArray(is[k]) && (is[k][0]?.id || o?.[0]?.id || u?.[0]?.id || v?.[0]?.id)) { rows(o ?? [], p ? u : [], q ? v : [], is[k], `${at}/${id}/${k}`); continue; } const mine = p && !same(u, o), his = q && !same(v, o); const ok = !x ? same(is[k], p ? u : v) : mine && his ? same(is[k], u) || same(is[k], v) || Array.isArray(is[k]) : same(is[k], mine ? u : his ? v : o); if (!ok) fail(W, `${at}/${id}/${k} is ${JSON.stringify(is[k])}: before ${JSON.stringify(o)}, ${who} ${JSON.stringify(u)}, ${other} ${JSON.stringify(v)}`); } } };
  for (const p of PARTS) if (p !== "board" && p !== "desk") rows(base[p], a[p], b[p], r[p], p);
  S.shop = r; for (const t of tabs) { await P(t).evaluate(() => app.shopHistory.clear()); reset(t); } for (const t of tabs) await check(t, "after a cut");
}
const began = Date.now(); const A = await openTab("A"); A.loc = X.parse("#/"); for (const n of ["B", "C"]) { const B = await openTab(n); B.loc = X.parse("#/"); }
S.counts = {}; for (step = 1; step <= STEPS && !problems.length; step++) if (LIVE && tabs.length > 1 && rnd(12) === 0) await cut(); else await one(tabs.length > 1 && rnd(2) ? pick(tabs) : tabs[0]);
if (!problems.length && LIVE) { await A.page.waitForTimeout(300); const d = X.diff(S.shop, JSON.parse(JSON.stringify(srv.shop))); if (d.length) fail(A, `server ${d.join()}`); }
console.log(`seed ${SEED}: ${step - 1} steps, ${problems.length} problems, adopted ${S.adopted || 0}/${S.content || 0}, ${((Date.now() - began) / 1000).toFixed(1)} s`);
if (process.env.COUNTS) console.log(JSON.stringify(S.counts));
await browser.close(); srv.close(); fs.rmSync(file, { force: true }); process.exit(problems.length ? 1 : 0);
