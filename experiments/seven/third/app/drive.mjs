import { chromium, fresh, server, sleep } from "./lib.mjs";
const [seed0 = "1", rounds = "10", stepsPer = "14", port = "4810", kill = ""] = process.argv.slice(2);
let seed = +seed0 * 7919 + 13;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648), seed / 2147483648);
const pick = a => a[Math.floor(rnd() * a.length)];
const file = new URL(`./drive-${port}.jsonl`, import.meta.url).pathname;
fresh(file);
let srv = await server(port, file);
const url = `http://localhost:${port}/`;
const browser = await chromium.launch();
const problems = [], log = [], misses = {}, counts = {};
const bad = (...m) => { const t = m.map(x => (typeof x === "string" ? x : JSON.stringify(x))).join(" "); problems.push(t); const id = t.match(/\b\w~[\w]{8}-\w{4}/g)?.[0]; if (id && people[2]) writeFileSync(`case-${port}-${problems.length}.txt`, t.slice(0, 3000) + "\n" + log.filter(l => l[2] >= round - 1).map(l => l.join(" ")).join("\n") + "\n" + trace(id, "true") + "\n" + JSON.stringify(recs)); console.log("PROBLEM", t.slice(0, 1500)); };
const inPage = () => {
  const tag = (window.__tag ??= sessionStorage.tag ?? "z");
  let n = 0; const real = crypto.randomUUID.bind(crypto);
  crypto.randomUUID = () => `${sessionStorage.tag ?? "z"}~${real().slice(0, 13)}`;
  window.flat = () => {
    const out = {}, d = app.json(app.plan);
    const put = (kind, parent, row, keys) => { out[row.id] = { kind, parent }; for (const k of keys) out[row.id][k] = k === "labels" ? [...row[k]].sort().join() : row[k]; };
    for (const m of d.members) put("member", "", m, ["name"]);
    for (const b of d.boards) { put("board", "", b, ["name"]); for (const c of b.columns) put("column", b.id, c, ["name"]);
      for (const c of b.cards) { put("card", b.id, c, ["title", "notes", "due", "assignee", "column", "labels"]); for (const i of c.checklist) put("item", c.id, i, ["text", "done"]); } }
    return out;
  };
  window.dragged = []; addEventListener("dragstart", e => dragged.push(e.target.dataset?.id), true); window.ev = []; for (const t of ["mousedown", "mouseup", "click", "dragstart", "dragend", "drop", "focusin", "focusout"]) addEventListener(t, e => { ev.push([Math.round(performance.now()), t, (e.target.localName ?? "?") + "." + (e.target.className ?? "") + (e.target.name ?? "") + "=" + (e.target.value ?? "").slice?.(0, 8)].join(" ")); if (ev.length > 24) ev.shift(); }, true);
  window.changed = (a, b) => { const r = []; for (const id in a) if (!b[id]) r.push([id, "-", 0, a[id].kind]); for (const id in b) if (!a[id]) r.push([id, "+", 0, b[id].kind]); else for (const k in b[id]) if (k !== "kind" && k !== "parent" && a[id][k] !== b[id][k]) r.push([id, k, b[id][k], a[id][k]]); return r; };
  window.atomic = selectorOrFn => { const before = flat(); const el = typeof selectorOrFn === "string" ? document.querySelector(selectorOrFn) : null; if (el) { if (el.disabled) return null; el.click(); } else return null; return changed(before, flat()); };
  window.shown = root => {
    const q = (e, s) => [...e.querySelectorAll(s)], sel = s => (s ? [s.value, s.selectedOptions[0]?.textContent, q(s, "option").map(o => o.textContent + (s.multiple && o.selected ? "*" : "")).join("|")] : null);
    const d = root.querySelector("dialog");
    return { boards: q(root, "nav button").map(b => b.textContent + b.getAttribute("aria-current")), name: root.querySelector(".board-name")?.value,
      columns: q(root, "plan-column").map(c => [c.querySelector(".column-name").value, c.querySelector(".number").textContent, c.querySelector(".delete-column").disabled, q(c, "plan-card").map(k => k.dataset.id + k.textContent.replace(/\s+/g, " "))]),
      people: q(root, ".member-name").map(i => i.value), bar: [root.querySelector("[name=search]").value, sel(root.querySelector("[name=by-assignee]")), sel(root.querySelector("[name=by-label]")), root.querySelector(".undo").disabled, root.querySelector(".redo").disabled, root.querySelector(".steps").textContent, root.querySelector(".online").textContent],
      dialog: d.open && [d.querySelector("[name=title]")?.value, d.querySelector("[name=notes]")?.value, d.querySelector("[name=due]")?.value, sel(d.querySelector("[name=assignee]")), sel(d.querySelector("[name=column]")), sel(d.querySelector("[name=labels]")), q(d, "ol li").map(l => [l.dataset.item, l.querySelector("[type=checkbox]").checked, l.querySelector(".item-text").value])] };
  };
  window.delUndo = sel => { const el = document.querySelector(sel); if (!el || el.disabled) return []; app.flush(); app.mine.flush(); const a = flat(), i = app.mine.currentIndex; el.click(); app.flush(); app.mine.flush(); app.mine.undo(); app.flush(); const b = flat(); return changed(a, b).concat(app.mine.currentIndex === i ? [] : [["index", i, app.mine.currentIndex]]); };
  window.compareShown = () => { app.flush(); const a = JSON.stringify(shown(document.querySelector("plan-app"))); const x = document.createElement("plan-app"); document.body.append(x); app.flush(); const b = JSON.stringify(shown(x)); x.remove(); return a === b ? null : [a, b]; };
};
const difference = (x, y) => { let i = 0; while (x[i] === y[i]) i++; return ["at", i, x.slice(Math.max(0, i - 150), i + 150), "NOW", y.slice(Math.max(0, i - 150), i + 150)]; };
const trace = (id, k) => people.map(p => p.tag + ":\n" + (p.page.ops ?? []).flatMap(([t, d, x]) => { let m; try { m = JSON.parse(x); } catch { return []; } return (m.ops ?? []).filter(o => { const s = JSON.stringify(o[2]); const val = JSON.stringify(o[3]) ?? ""; return (s.includes(id) && (s.endsWith(`"${k}"]`) || s.endsWith(`["${id}"]]`) || s.endsWith("true]"))) || val.includes(id); }).map(o => [t, d, m.hi ? "HI" : "", JSON.stringify(m.no ?? ""), o[0], o[1], JSON.stringify(o[2]), (JSON.stringify(o[3]) ?? "").includes(id) ? "…" + (/"id":"ID".{0,400}/.exec("") ?? "") + JSON.stringify(find(o[3], id)) : JSON.stringify(o[3]).slice(0, 80)].join(" ")); }).slice(-30).join("\n")).join("\n");
const find = (v, id) => { if (v?.id === id) return v; if (v && typeof v === "object") for (const x of Object.values(v)) { const f = find(x, id); if (f) return f; } };
const flatParent = (c, id) => c.find(x => x[1] === "+" && ["board", "card"].includes(x[3]) && x[0] !== id)?.[0];
const history = id => recs.filter(r => (r.k === "+" || r.k === "-" || r.id === id) && (r.id === id || r.kind)).slice(-14).map(r => [r.t, r.who, r.id.slice(0, 6), r.k, r.v, r.why].join(" "));
const canon = v => JSON.stringify(v, (k, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
const contexts = [], people = [];
const watch = (page, tag) => {
  page.on("console", m => { if (!/WebSocket connection to|ERR_INTERNET_DISCONNECTED|ERR_CONNECTION_REFUSED/.test(m.text())) { const id = m.text().match(/\w~[\w-]+/g)?.at(-1); bad("console", tag, m.type(), m.text(), Date.now() % 100000, id ? history(id) : ""); } });
  page.on("pageerror", e => bad("pageerror", tag, e.stack));
};
async function open(context, tag) {
  const page = await context.newPage(); page.setDefaultTimeout(700); watch(page, tag);
  page.on("websocket", ws => { const id = Math.random().toString(36).slice(2, 5); const f = (page.frames_ ??= []); page.wire = (page.wire ?? []); const add = d => x => { page.wire.push(`${Date.now() % 1000000} ${id} ${d} ${String(x.payload ?? "").slice(0, 260)}`); if (page.wire.length > 40) page.wire.shift(); (page.ops ??= []).push([Date.now() % 100000, d, x.payload]); }; ws.on("framesent", add(">")); ws.on("framereceived", add("<")); ws.on("close", add("closed")); add("opened")({}); });
  await page.addInitScript(t => (sessionStorage.tag = t), tag); await page.addInitScript(inPage);
  await page.goto(url); return page;
}
for (const [c, tags] of [[0, ["a", "b"]], [1, ["c"]]]) {
  contexts[c] = await browser.newContext(); contexts[c].off = false;
  for (const tag of tags) people.push({ tag, n: 0, context: contexts[c], page: await open(contexts[c], tag) });
}
let recs = [], start = {}, round = 1, hiddenIn = 0;
const rec = (p, changes, why) => { const gone = new Set((changes ?? []).filter(x => x[1] === "-").map(x => x[0])); const nested = x => x[1] === "-" && ["card", "column", "item"].includes(x[3]) && (changes.some(y => y[1] === "-" && (x[3] === "item" ? y[3] !== "item" : y[3] === "board"))); for (const [id, k, v, old] of changes ?? []) recs.push({ nested: nested([id, k, v, old]), t: Date.now() % 100000, who: p.tag, id, k, v, old, why, kind: k === "+" || k === "-" ? old : undefined }); };
const READY = p => p.page.waitForFunction(() => window.app && document.querySelector("plan-bar .online"), null, { timeout: 5000 });

async function type(p, locator, id, k, clear = true) {
  const text = `${p.tag}${++p.n}${pick(["x", " two words", "é", ""])}`;
  let how = "fill"; const before = await p.page.evaluate(([id, k]) => flat()[id]?.[k], [id, k]);
  if (rnd() < 0.5) await locator.fill(text);
  else { how = "keys"; await locator.click(); await p.page.keyboard.press("ControlOrMeta+a"); await p.page.keyboard.type(text, { delay: pick([0, 5]) }); }
  const now = await p.page.evaluate(([id, k]) => flat()[id]?.[k], [id, k]);
  const focus = await p.page.evaluate(() => { const e = document.activeElement; return [e.tagName, e.name, e.className, e.value, ev.join(" | "), e.closest("[data-column],[data-item],[data-member],section")?.outerHTML.slice(0, 80), app.view.cardId]; });
  recs.push({ t: Date.now() % 100000, who: p.tag, id, k, v: now === text ? text : undefined, wanted: now === undefined || focus[4].split(" | ").slice(-3).some(x => x.includes("focusout input.title") || x.includes("focusout textarea")) || (how === "keys" && focus[3] !== text && !(focus[3] === now)) ? (now === undefined || (misses.focus ??= []).push(focus.slice(0, 4).join()), undefined) : text, now, before, how, focus, why: "type" });
}
async function step(p) {
  const { page } = p, ev = (f, a) => page.evaluate(f, a);
  const s = await ev(() => ({ dialog: app.view.cardId && document.querySelector("dialog").open ? app.view.cardId : null, boards: app.plan.boards.map(b => b.id), board: app.board()?.id, columns: app.board()?.columns.map(c => c.id) ?? [], cards: [...document.querySelectorAll("plan-card")].map(c => c.dataset.id), members: app.plan.members.map(m => m.id), items: app.openCard()?.checklist.map(i => i.id) ?? [], undo: app.mine.canUndo, redo: app.mine.canRedo }));
  const r = rnd();
  let what;
  const go = async (name, fn) => { what = name; counts[name] = (counts[name] ?? 0) + 1; log.push([p.tag, name, round, Date.now() % 100000]); await fn(); };
  const reload = async () => { p.again = true; await page.reload({ timeout: 5000 }); p.removed = new Set(); await READY(p); };
  const undo = async kind => { const n = 1 + Math.floor(rnd() * 3); for (let i = 0; i < n; i++) { const t0 = Date.now() % 100000, i0 = await ev(() => app.mine.currentIndex), c = await ev(k => atomic("plan-bar ." + k), kind), i1 = await ev(() => app.mine.currentIndex); if (c && Math.abs(i1 - i0) > 1) { counts.many = (counts.many ?? 0) + 1; hiddenIn = round; } log.push([p.tag, "=" + kind, round, t0, JSON.stringify(c)?.slice(0, 300)]); if (!c) break; rec(p, c, kind); if (!c.length) { counts.hidden = (counts.hidden ?? 0) + 1; hiddenIn = round; }
      if (kind === "undo") for (const [id, k, v, old] of c) {
        if (k === "+" && !c.some(x => x[1] === "+" && x[0] === flatParent(c, id)) && !recs.some(x => x.id === id && x.k === "-" && x.who === p.tag) && !p.removed?.has(id)) bad("undo of", p.tag, "brought back what they did not delete", id, c), writeFileSync(`case-${port}-${round}-u.txt`, log.filter(l => l[2] === round).map(l => l.join(" ")).join("\n") + "\n" + JSON.stringify(recs));
        if (k === "-" && !id.startsWith(p.tag + "~") && !c.some(x => x[1] === "-" && x[0].startsWith(p.tag + "~") && ["board", "card"].includes(x[3]))) bad("undo of", p.tag, "took away a row of somebody else", id, c);
        if (["title", "notes", "name", "text"].includes(k) && /^[abc]\d+(x| two words|é)?$/.test(old) && !old.startsWith(p.tag)) bad("undo of", p.tag, "changed what somebody else typed last", id, k, old, "->", v);
      } } };
  const del = async sel => { const c = await ev(x => atomic(x), sel); rec(p, c, "delete"); for (const x of c ?? []) if (x[1] === "-") (p.removed ??= new Set()).add(x[0]); };
  if (r < 0.10) return go("undo", () => undo("undo"));
  if (r < 0.15) return go("redo", () => undo("redo"));
  if (r < 0.17) return go("reload", reload);
  if (r < 0.20) return go("offline", async () => { p.context.off = !p.context.off; await p.context.setOffline(p.context.off); });
  if (s.dialog) {
    const d = page.locator("dialog"), id = s.dialog;
    if (r < 0.32) return go("title", () => type(p, d.locator("[name=title]"), id, "title"));
    if (r < 0.42) return go("notes", () => type(p, d.locator("[name=notes]"), id, "notes"));
    if (r < 0.47) return go("due", async () => { const v = `2027-0${1 + Math.floor(rnd() * 9)}-1${Math.floor(rnd() * 9)}`; await d.locator("[name=due]").fill(v); recs.push({ who: p.tag, id, k: "due", v }); });
    if (r < 0.53) return go("assignee", async () => { const v = pick(["", ...s.members]); await d.locator("[name=assignee]").selectOption(v); recs.push({ who: p.tag, id, k: "assignee", v }); });
    if (r < 0.60) return go("labels", async () => { const v = ["bug", "idea", "urgent", "later", "design"].filter(() => rnd() < 0.4); await d.locator("[name=labels]").selectOption(v); recs.push({ who: p.tag, id, k: "labels", v: [...v].sort().join() }); });
    if (r < 0.63 && s.columns.length) return go("column", async () => { const v = pick(s.columns); await d.locator("[name=column]").selectOption(v); recs.push({ who: p.tag, id, k: "column", v }); });
    if (r < 0.70) return go("add item", async () => { const t = `${p.tag}${++p.n}`; await d.locator(".add-item input").fill(t); await d.locator(".add-item input").press("Enter"); });
    if (r < 0.90 && s.items.length) { const item = pick(s.items), li = d.locator(`[data-item="${item}"]`);
      return pick([() => go("item text", () => type(p, li.locator(".item-text"), item, "text")), () => go("item done", async () => { rec(p, await ev(i => atomic(`[data-item="${i}"] [type=checkbox]`), item)); }), () => go("item up", () => li.locator(".up").click()), () => go("item down", () => li.locator(".down").click()), () => go("item remove", () => del(`[data-item="${item}"] .remove-item`))])(); }
    return go("close", () => (rnd() < 0.5 ? d.locator(".close").click() : page.keyboard.press("Escape")));
  }
  if (!s.boards.length || (r < 0.24 && s.boards.length < 3)) return go("add board", async () => { const f = page.locator(".add-board input"); await f.fill(`${p.tag}${++p.n}`); await f.press("Enter"); });
  if (r < 0.25) return go("delete+undo", async () => { const c = await ev(x => delUndo(x), pick([".delete-board", ".delete-board", `[data-id="${pick(s.cards) ?? 0}"] .delete`, `[data-column="${pick(s.columns)}"] .delete-column`])); if (c.length) bad("deleted and taken back at once, but", p.tag, "round", round, c, history(c[0][0]), log.filter(l => l[0] === p.tag).slice(-20).map(l => l[1]).join()); });
  if (r < 0.26) return go("delete board", async () => { await del(".delete-board"); if (rnd() < 0.7) await undo("undo"); });
  if (r < 0.30) return go("pick board", () => page.locator(`[data-board="${pick(s.boards)}"]`).click());
  if (r < 0.32) return go("board name", () => type(p, page.locator(".board-name"), s.board, "name"));
  if (r < 0.40 || s.cards.length < 3) return go("add card", async () => { const f = page.locator(`[data-column="${pick(s.columns)}"] .add-card input`); await f.fill(`${p.tag}${++p.n}`); await f.press("Enter"); });
  if (r < 0.55) return go("open", async () => { const c = page.locator(`[data-id="${pick(s.cards)}"]`); if (rnd() < 0.5) await c.locator(".open").click(); else { await c.focus(); await page.keyboard.press("Enter"); } });
  if (r < 0.63) return go("drag", async () => { const from = pick(s.cards), to = rnd() < 0.7 ? `[data-id="${pick(s.cards)}"]` : `[data-column="${pick(s.columns)}"] ul`; await ev(() => (window.dragged = [])); const took = async () => { for (const id of await ev(() => window.dragged)) if (!id) hiddenIn = round; else recs.push({ who: p.tag, id, k: "column", v: undefined }); }; await page.locator(`[data-id="${from}"] b`).dragTo(page.locator(to).first()).catch(async e => { await page.mouse.up(); await took(); await reload(); throw e; }); await took(); if (!(await ev(() => window.ev.slice(-4).some(x => x.includes(" drop ")) && window.ev.slice(-4).some(x => x.includes(" dragend "))))) { counts.stuck = (counts.stuck ?? 0) + 1; await page.mouse.up().catch(() => {}); await took(); await reload(); }  });
  if (r < 0.71) return go("key move", async () => { const c = pick(s.cards), key = pick(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]); await page.locator(`[data-id="${c}"]`).focus(); await page.keyboard.press("Alt+" + key); recs.push({ who: p.tag, id: c, k: "column", v: undefined }); });
  if (r < 0.75) return go("delete card", () => del(`[data-id="${pick(s.cards)}"] .delete`));
  if (r < 0.77 && s.columns.length < 5) return go("add column", async () => { const f = page.locator(".add-column input"); await f.fill(`${p.tag}${++p.n}`); await f.press("Enter"); });
  if (r < 0.80) return go("column name", async () => { const c = pick(s.columns); await type(p, page.locator(`[data-column="${c}"] .column-name`), c, "name"); });
  if (r < 0.83) return go("column move", () => page.locator(`[data-column="${pick(s.columns)}"] ${pick([".left", ".right"])}`).click());
  if (r < 0.845) return go("delete column", () => del(`[data-column="${pick(s.columns)}"] .delete-column`));
  if (r < 0.88 && s.members.length < 6) return go("add member", async () => { const f = page.locator(".add-member input"); await f.fill(`${p.tag}${++p.n}`); await f.press("Enter"); });
  if (r < 0.90 && s.members.length) return go("member name", async () => { const m = pick(s.members); await type(p, page.locator(`[data-member="${m}"] .member-name`), m, "name"); });
  if (r < 0.92 && s.members.length) return go("remove member", () => del(`[data-member="${pick(s.members)}"] .remove-member`));
  if (r < 0.95) return go("search", () => page.locator("[name=search]").fill(pick(["", "", "a", "b1", "c"])));
  if (r < 0.98) return go("filter label", () => page.locator("[name=by-label]").selectOption(pick(["", "", "bug", "idea"])));
  return go("filter person", () => page.locator("[name=by-assignee]").selectOption(pick(["", ...s.members])));
}
async function settle(round) {
  for (const c of contexts) if (c.off) { c.off = false; await c.setOffline(false); }
  const t = Date.now(); let states, left;
  for (;;) {
    states = await Promise.all(people.map(p => p.page.evaluate(() => [app.json(app.plan), app.server.open, app.server.waiting])));
    const onServer = await fetch(url + "plan.json").then(r => r.json()).catch(() => null);
    left = new Set([canon(onServer), ...states.map(s => canon(s[0]))]).size;
    if (left === 1 && states.every(s => s[1] && !s[2])) break;
    if (Date.now() - t > 14000) { await dump("diverged", onServer);
      if (left === 1) { for (const p of people) if (states[people.indexOf(p)][2] || !states[people.indexOf(p)][1]) console.log(p.tag, "WIRE\n" + p.page.wire.slice(-14).join("\n")); const t2 = Date.now(); while (Date.now() - t2 < 50000 && (await Promise.all(people.map(p => p.page.evaluate(() => app.server.open && !app.server.waiting)))).includes(false)) await sleep(500); console.log("came right after another", Date.now() - t2, "ms", people.map(p => p.page.wire.slice(-4).join("\n")).join("\n--\n")); }
      bad("round", round, "not the same after 14 s", states.map(s => [s[1], s[2], canon(s[0]).length]), canon(onServer)?.length); return false; }
    await sleep(60);
  }
  return Date.now() - t;
}
import { writeFileSync } from "node:fs";
async function dump(why, onServer) {
  const all = {}; for (const p of people) all[p.tag] = await p.page.evaluate(() => ({ json: app.json(app.plan), raw: JSON.parse(JSON.stringify(app.plan)), shown: shown(document.querySelector("plan-app")), view: app.json(app.view) }));
  const order = d => d.boards.map(b => [b.name, b.columns.map(c => c.id.slice(0, 6) + c.name).join(), ...b.cards.map(c => c.id.slice(0, 6) + "@" + c.column.slice(0, 6))].join(" ")).join(" || ");
  writeFileSync("dump-" + why + ".json", JSON.stringify({ all, onServer, recs, log: log.slice(-60) }, null, 1)); if (!process.env.LONG) return;
  if (onServer) console.log("server   ", order(onServer)); for (const t in all) { console.log(t, "json   ", order(all[t].json)); console.log(t, "raw    ", order(all[t].raw)); }
  for (const t in all) for (const k of ["json", "raw"]) if (onServer) { const x = canon(all[t][k]), y = canon(onServer); if (x !== y) { let i = 0; while (x[i] === y[i]) i++; console.log(t, k, "differs at", i, x.slice(i - 80, i + 60), "SERVER", y.slice(i - 80, i + 60)); } }
  writeFileSync("dump-" + why + ".json", JSON.stringify({ all, onServer, recs, log: log.slice(-60) }, null, 1));
}
async function check(round) {
  const waited = await settle(round); if (waited === false) return false;
  const end = await people[0].page.evaluate(() => flat());
  const alive = id => id === "" || (end[id] && alive(end[id].parent));
  const parents = { ...start }; for (const id in end) parents[id] = end[id];
  const removedBy = id => { for (let x = id; x; x = parents[x]?.parent) if (recs.some(r => r.id === x && r.k === "-")) return true; return !parents[id]; };
  if (hiddenIn !== round) for (const id in start) if (!end[id] && !removedBy(id)) bad("round", round, "lost row that nobody deleted", id, start[id]);
  if (hiddenIn === round) recs = recs.map(r => (r.k === "+" || r.k === "-" ? r : { ...r, who: r.who + Math.random() }));
  const places = Map.groupBy(recs.filter(r => r.k !== "+" && r.k !== "-"), r => r.id + " " + r.k);
  for (const [place, list] of places) {
    if (hiddenIn === round) break; const [id, k] = place.split(" "), last = list.at(-1);
    if (!end[id] || new Set(list.map(r => r.who)).size > 1) continue;
    if (last.v === undefined) { if (last.why === "type" && last.wanted && last.wanted !== end[id][k]) bad("round", round, "typed text is not there", place, last, "end", end[id][k], history(id), log.filter(l => l[0] === last.who).slice(-16).map(l => l[1]).join()); continue; }
    if (end[id][k] !== last.v) bad("round", round, "what one person did is gone:", place, list.map(r => [r.who, r.v, r.why]), "end:", end[id][k]), writeFileSync(`case-${port}-${round}.txt`, log.filter(l => l[2] === round).map(l => l.join(" ")).join("\n") + "\n" + trace(id, k) + "\n" + JSON.stringify(recs));
  }
  if (hiddenIn !== round) for (const id in start) if (end[id]) for (const k in start[id]) if (!places.has(id + " " + k) && start[id][k] !== end[id][k]) bad("round", round, "changed, but nobody did it:", id, k, start[id][k], "->", end[id][k], history(id), "parent", end[id].parent), console.log(trace(id, k), (writeFileSync(`case-${port}-${round}.txt`, log.filter(l => l[2] === round).map(l => l.join(" ")).join("\n") + "\n" + trace(id, k) + "\n" + JSON.stringify(recs)), ""));
  for (const list of Map.groupBy(recs.filter(r => r.k === "+" || r.k === "-"), r => r.id).values()) {
    const { id, k } = list.at(-1), parent = parents[id]?.parent;
    if (new Set(list.map(r => r.who)).size === 1 && k === "-" && !list.at(-1).nested && end[id]) bad("round", round, "deleted row is there", id, list);
  }
  for (const p of people) { const d = await p.page.evaluate(() => compareShown()); if (d) bad("round", round, p.tag, "element shows something else than a new one", d[0], "NEW:", d[1]); }
  // the same view everywhere, and in a fresh page of somebody new, and a fresh tab
  const all = await people[0].page.evaluate(() => [app.plan.boards.map(b => b.id), app.plan.boards.map(b => b.cards.map(c => c.id))]);
  const at = Math.floor(rnd() * all[0].length), boardId = all[0][at] ?? null, cardId = pick(all[1][at]?.length ? all[1][at] : [null]) ?? null;
  const other = await browser.newContext(), extra = [await open(other, "y"), await open(contexts[round % 2], "y")];
  const look = async page => { await page.waitForFunction(() => window.app?.server.open && !app.server.waiting, null, { timeout: 9000 }); await sleep(40);
    return page.evaluate(([boardId, cardId]) => { Object.assign(app.view, { boardId, cardId, search: "", label: "", assignee: "" }); app.flush(); const s = shown(document.querySelector("plan-app")); s.bar.splice(3, 3); s.bar[1] = s.bar[1][2]; return [app.json(app.plan), JSON.stringify(s)]; }, [boardId, cardId]); };
  const looks = []; for (const page of [...people.map(p => p.page), ...extra]) looks.push(await look(page));
  const names = ["a", "b", "c", "new person", "new tab"];
  looks.forEach((l, i) => { if (canon(l[0]) !== canon(looks[0][0])) bad("round", round, "data of", names[i], "differs"); if (l[1] !== looks[0][1]) bad("round", round, "page of", names[i], "shows something else:", l[1], "a:", looks[0][1]); });
  if (looks.some(l => canon(l[0]) !== canon(looks[0][0]))) await dump("shown", looks[4][0]);
  for (const p of people) { await p.page.evaluate(() => { app.view.cardId = null; app.flush(); }); }
  await extra[1].close(); await other.close();
  start = await people[0].page.evaluate(() => flat()); recs = []; for (const p of people) p.page.ops = [];
  return waited;
}
async function solo(round) { // one person, nobody else: all steps back is the beginning, all again is the end
  const p = pick(people), full = () => p.page.evaluate(() => { app.flush(); return [app.json(app.plan), app.mine.currentIndex, app.mine.length]; });
  await p.page.evaluate(() => app.mine.clear());
  const s0 = await full(), n = 10; let k = 0; p.again = false;
  while (k < n) { const mark = log.length; const r = seed; await step(p).catch(() => {}); if (p.again || log.at(-1)?.[1] === "offline") { const again = p.again; p.again = false; for (const c of contexts) if (c.off) { c.off = false; await c.setOffline(false); } await READY(p); if (again) s0[0] = (await full())[0]; } k++; }
  const s1 = await full();
  await p.page.evaluate(() => { while (app.mine.canUndo) app.mine.undo(); }); const back = await full();
  if (canon(back[0]) !== canon(s0[0])) bad("round", round, "solo: all undone is not the beginning", p.tag, log.slice(-n), difference(canon(s0[0]), canon(back[0])));
  await p.page.evaluate(() => { while (app.mine.canRedo) app.mine.redo(); }); const again = await full();
  await p.page.evaluate(n => app.mine.travelTo(n), s1[1]); const again2 = await full();
  if (canon(again2[0]) !== canon(s1[0])) bad("round", round, "solo: all redone is not the end", p.tag, log.slice(-n), difference(canon(s1[0]), canon(again2[0])));
  await settle(round); start = await people[0].page.evaluate(() => flat()); recs = [];
}
const begin = Date.now(); let steps = 0, slow = 0; 
for (; round <= +rounds; round++) {
  await Promise.all([...people.map(async p => { for (let i = 0; i < +stepsPer; i++) { steps++; await step(p).catch(e => { const w = log.findLast(l => l[0] === p.tag && l[1][0] !== "=")[1]; (log.push([p.tag, "MISSED " + w, round, Date.now() % 100000, e.message.split("\n")[0]]), misses[w] ??= []).push(e.message.split("\n")[0]); if (!/Timeout|Execution context|detached|not attached|did not find/i.test(e.message)) bad("step", w, e.message); }); } }),
    kill && (async () => { await sleep(300 + rnd() * 1500); srv.kill("SIGKILL"); await sleep(rnd() * 800); srv = await server(port, file); })()]);
  const w = await check(round).catch(e => (bad("check", e.stack), false)); if (w === false) break; slow = Math.max(slow, w);
  if (round % 3 === 0) await solo(round).catch(e => bad("solo", e.stack));
  if (srv.log) { bad("server says", srv.log); srv.log = ""; }
  if (problems.length > 6 || Date.now() - begin > 105000) { console.log("stop at round", round); break; }
}
console.log({ seed0, steps, seconds: (Date.now() - begin) / 1000, slowest: slow, problems: problems.length, missed: Object.fromEntries(Object.entries(misses).map(([k, v]) => [k, v.length])), hidden: counts.hidden, many: counts.many, stuck: counts.stuck, counts: process.env.COUNTS && JSON.stringify(counts) });
if (process.env.COUNTS) console.log("misses", JSON.stringify(misses).slice(0, 600));
await browser.close(); srv.kill(); process.exit(0);
