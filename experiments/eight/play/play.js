// Plays with one app, or with two versions of it side by side.
import { World } from "./world.js";
import { see, acts, name } from "./see.js";
export const dice = (seed) => () => (seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff;
const WORDS = ["Tea", "Milk", "tea", " Milk ", "", "Milk", "<b>x</b>", "a", "Ada Lovelace", "ada@example.com", "😀 ok"], NUMBERS = ["1", "2", "0", "-1", "2.5", "10", "3", "1000", "", "40", "12", "19.99"], DATES = ["2027-03-10", "2027-03-09", "2027-03-11", "2026-12-31", ""];
/** So long does a person need for a step. Whatever is saved or drawn a little later is there by then */
const PAUSE = 300;
const KEYS = [{ key: "z", ctrl: true }, { key: "y", ctrl: true }, { key: "Z", ctrl: true, shift: true }, { key: "Escape" }, { key: "Delete" }, { key: "Enter" }, { key: "ArrowRight" }, { key: "ArrowLeft" }, { key: "?" }, { key: "s", ctrl: true }];
const setter = (win, n) => Object.getOwnPropertyDescriptor(win[n.localName === "textarea" ? "HTMLTextAreaElement" : n.localName === "select" ? "HTMLSelectElement" : "HTMLInputElement"].prototype, "value").set;

/** Does one step in this world. False if there is nothing of that name */
export async function act(w, step) {
  w.said = [];
  const tab = w.tabs[w.on], { win } = tab;
  if (step.what === "wait") await w.pass(step.ms);
  else if (step.what === "reload") await w.open(w.on);
  else if (step.what === "update") { w.page = w.next ?? w.page; for (const i of w.tabs.keys()) await w.open(i); }
  else if (step.what === "tab") { w.on = w.on ? 0 : 1; if (!w.tabs[w.on]) await w.open(w.on); }
  else if (step.what === "net" && w.people) { tab.net = step.to; if (step.to === "offline") w.cut(tab); win.dispatchEvent(new win.Event(step.to === "offline" ? "offline" : "online")); }
  else if (step.what === "server") { w.away = step.to === "away"; if (w.away) w.cut(); }
  else if (step.what === "person") { w.on = (w.on + 1) % w.people; if (!w.tabs[w.on]) await w.open(w.on); }
  else if (step.what === "calm") { w.away = false; w.full = false; for (const [i, t] of w.tabs.entries()) { t.net = "ok"; t.win.dispatchEvent(new t.win.Event("online")); } await w.pass(40000); for (const i of w.tabs.keys()) await w.open(i); await w.pass(5000); const all = w.tabs.map((t) => see(t.win).lines.join("\n")); if (all.some((x) => x !== all[0])) w.said.push("DIFFERENT for two people: " + all.join("\n  ---\n").slice(0, 900)); return true; }
  else if (step.what === "net") w.net = step.to, win.dispatchEvent(new win.Event(step.to === "offline" ? "offline" : "online"));
  else if (step.what === "full") w.full = !w.full;
  else if (step.what === "damage") { for (const [k, v] of w.store) w.store.set(k, v.slice(0, v.length / 2)); await w.open(w.on); }
  else if (step.what === "press") { const to = focused(win), more = { bubbles: true, cancelable: true, composed: true, key: step.key, ctrlKey: !!step.ctrl, metaKey: false, shiftKey: !!step.shift }; if (to.dispatchEvent(new win.KeyboardEvent("keydown", more)) && /^( |Enter)$/.test(step.key) && to.matches?.("button,summary") && !to.disabled) to.click(); to.dispatchEvent(new win.KeyboardEvent("keyup", more)); }
  else {
    const n = acts(win, tab).find((a) => a.what === step.what && a.name === step.name && a.nth === step.nth)?.el;
    if (!n) return false;
    w.field = n; const fire = (type, Kind = "MouseEvent", more = {}, to = n) => to.dispatchEvent(new win[Kind](type, { bubbles: true, cancelable: true, composed: true, ...more }));
    const leave = () => { const t = tab.typing; if (t && t.el !== n) { tab.typing = undefined; if (t.el.isConnected && t.was !== t.el.value) fire("change", "Event", {}, t.el); } };
    const enter = () => { leave(); if (n.focus && n.matches("button,a,input,select,textarea,[tabindex],summary")) n.focus(); else win.document.activeElement?.blur?.(); };
    if (step.what === "click" || step.what === "dblclick") {
      // As in a browser: the field before is left when the button goes down, and the click comes a moment later. What is gone by then is not clicked
      fire("pointerdown", "PointerEvent", { button: 0, buttons: 1 }); if (fire("mousedown")) enter(); await w.pass(40); if (!n.isConnected) return true;
      fire("pointerup", "PointerEvent", { button: 0 }); fire("mouseup"); const tap = () => (n.click ? n.click() : fire("click")); tap(); if (step.twice) { await w.pass(5); if (n.isConnected && !n.disabled) tap(); } // two clicks of a person are two events of the browser
      if (step.what === "dblclick") fire("dblclick");
    } else if (enter(), step.what === "type") {
      tab.typing ||= { el: n, was: n.value };
      if (step.key) {
        const go = fire("keydown", "KeyboardEvent", { key: step.key }); fire("keyup", "KeyboardEvent", { key: step.key });
        if (go && step.key === "Enter" && n.localName === "input" && n.form) { const b = [...n.form.elements].find((e) => e.type === "submit"); if (n.value !== tab.typing?.was) fire("change", "Event"), tab.typing = undefined; b ? b.click() : n.form.requestSubmit(); }
      } else {
        let text = step.text, at = text.length; if (step.add && n.selectionStart != null) { at = Math.min(step.at, n.value.length); text = n.value.slice(0, at) + step.text + n.value.slice(at); at += step.text.length; }
        fire("keydown", "KeyboardEvent", { key: "a" }); setter(win, n).call(n, text); try { n.setSelectionRange(at, at); } catch {}
        fire("input", "InputEvent", { data: step.text, inputType: "insertText" }); fire("keyup", "KeyboardEvent", { key: "a" });
        if (/^(date|time|range|color|month)$/.test(n.type)) fire("change", "Event"), tab.typing = undefined;
      }
    } else if (step.what === "choose") { const o = n.options[step.index % n.options.length]; if (!o) return false; setter(win, n).call(n, o.value); fire("input", "Event"); fire("change", "Event"); }
    else if (step.what === "drag") {
      const r = n.getBoundingClientRect(), other = step.over && acts(win, tab).filter((a) => a.what === "drag")[step.to]?.el.getBoundingClientRect(), p = ([x, y], i) => { const q = (i && other) || r; return { clientX: q.left + x * q.width, clientY: q.top + y * q.height, button: 0, buttons: 1, pointerId: 1, isPrimary: true }; };
      if (n.draggable === true) { const data = new win.DataTransfer(), to = acts(win, tab).filter((a) => a.what === "drag")[step.to]?.el ?? n; for (const [t, e] of [["dragstart", n], ["dragenter", to], ["dragover", to], ["drop", to], ["dragend", n]]) fire(t, "DragEvent", { dataTransfer: data }, e); }
      else { fire("pointerdown", "PointerEvent", p(step.points[0], 0)); fire("mousedown", "MouseEvent", p(step.points[0], 0)); await w.settle(); for (const x of step.points.slice(1)) fire("pointermove", "PointerEvent", p(x, 1)), fire("mousemove", "MouseEvent", p(x, 1)), await w.settle(); if (!step.open) fire("pointerup", "PointerEvent", { ...p(step.points.at(-1), 1), buttons: 0 }), fire("mouseup", "MouseEvent", p(step.points.at(-1), 1)); }
    }
  }
  await w.settle(); await w.pass(PAUSE); window.onStep?.();
  return true;
}
/** All that somebody sees and hears after a step. In the other tab too */
/** What is saved now. Nobody sees it, so it is no difference. But when it differs, something to see is often only one step away */
const data = (w) => { const out = []; for (const t of w.people ? [] : w.tabs.slice(0, 1)) for (let i = 0; i < t.win.localStorage.length; i++) { const k = t.win.localStorage.key(i); out.push(k + "=" + t.win.localStorage.getItem(k)); } return out.sort().join("\n"); };
export const view = (w) => { const all = w.tabs.map((t) => see(t.win)); return { lines: all.flatMap((v, i) => (i ? ["· other tab ·", ...v.lines] : v.lines)), looks: all.flatMap((v, i) => (i ? ["", ...v.looks] : v.looks)), said: [...w.said], data: data(w) }; };

const param = (k, d) => +(new URLSearchParams(location.search).get(k) ?? d), HOT = param("hot", 10), HINTS = param("hints", 3);
const plain = (s) => s.replace(/\d+/g, "#").slice(0, 30);
const focused = (win) => { let a = win.document.activeElement; while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement; return a ?? win.document.body; };
/** Does this button, or the part of the page around it, wait for keys? (React waits for everything on the element of the whole app.) */
const keys = (tab) => { const a = focused(tab.win); if (!a.matches("button,[tabindex],[role=button]")) return []; for (let n = a; n; n = n.parentNode ?? n.host) if (tab.seen.get(n)?.has("keydown")) return [" ", "ArrowUp", "ArrowDown", "Escape", "ArrowLeft", "ArrowRight", "Enter"].map((key, i) => ({ what: "press", key, key2: `on ${plain(name(a))} ${key}`, weight: tab.seen.get(n).size > 20 ? 0.1 : i < 3 ? 1.5 : 0.4 })); return []; };
/** Chooses the next step: what was done seldom comes more often. used: how often each was done, in all sessions. near: how often it made the changed lines run */
export function choose(w, r, used, words, near) {
  const tab = w.tabs[w.on], all = acts(tab.win, tab).map((a) => ({ ...a, key: `${a.what} ${plain(a.name)} ${Math.min(a.nth, 2)}` }));
  const extra = [{ what: "wait", ms: [200, 1000, 5000, 30000, 61000, 180000][Math.floor(r() * 6)] }, { what: "reload" }, ...(w.people ? [{ what: "person" }, { what: "person" }, { what: "net", to: ["ok", "ok", "slow", "offline"][Math.floor(r() * 4)] }, { what: "server", to: w.away ? "back" : "away" }] : [{ what: "tab" }]), ...(w.api ? [{ what: "net", to: ["ok", "slow", "slow", "broken", "offline"][Math.floor(r() * 5)] }] : []), { what: "full" }, { what: "damage" }, ...(["keydown", "keyup"].some((t) => tab.seen.get(tab.win)?.has(t)) ? KEYS.map((k) => ({ what: "press", ...k, key2: k.key + (k.ctrl ? "ctrl" : "") })) : []), ...keys(tab)].map((e) => ({ ...e, step: e, key: e.what + (e.to ?? e.key2 ?? ""), w: e.weight ?? (/full|damage/.test(e.what) ? 0.05 : 0.25) }));
  const list = [...all, ...extra], heat = (a) => (near?.get(a.key) ?? 0) / (used.get(a.key) || 1), weight = (a) => ((a.w ?? 1) / (1 + (used.get(a.key) ?? 0)) ** 0.7 + (a.w ?? 1) * 0.02) * (1 + HOT * heat(a) * Math.max(1, (used.get(a.key) ?? 0) ** 0.4)); let x = r() * list.reduce((n, a) => n + weight(a), 0), a = list[0];
  for (const l of list) if ((x -= weight(l)) <= 0) { a = l; break; }
  used.set(a.key, (used.get(a.key) ?? 0) + 1); if (near) near.last = a.key;
  const { el, key, w: _, step: own, key2: __, ...rest } = a, step = own ? { ...own, key2: undefined, weight: undefined } : rest, pick = (l) => l[Math.floor(r() * l.length)];
  if (step.what === "click" && r() < 0.1) step.twice = true;
  if (step.what === "choose") step.index = Math.floor(r() * 12);
  if (step.what === "drag") { step.to = Math.floor(r() * 9); step.points = [0, 1, 2].map(() => [Math.round(r() * 100) / 100, Math.round(r() * 100) / 100]); if (r() < 0.1) step.open = true; if (r() < 0.5) step.over = true; }
  if (step.what === "type") {
    const t = el.type;
    if (r() < 0.18) step.key = pick(["Enter", "Enter", "Escape", "ArrowDown", "ArrowUp"]);
    else if (t === "date") step.text = pick(DATES); else if (t === "time") step.text = pick(["09:00", "17:30", ""]); else if (t === "number" || t === "range" || el.inputMode === "numeric" || el.inputMode === "decimal") step.text = pick([...NUMBERS, ...words.numbers]);
    else if (r() < 0.25) { step.add = true; step.text = pick(["a", " ", "1", "x"]); step.at = Math.floor(r() * 6); } else step.text = pick(r() < 0.3 ? NUMBERS : [...WORDS, ...words.texts]);
  }
  return step;
}
const line = (v) => JSON.stringify([v.lines, v.said]);
/** What is different between two views: the lines that only one has. */
export const diff = (a, b) => { const A = [...a.said, ...a.lines], B = [...b.said, ...b.lines], left = [...B]; const only = A.filter((x) => { const i = left.indexOf(x); return i < 0 || (left.splice(i, 1), false); }); return { before: only, now: left, order: !only.length && !left.length }; };

const same = (a, b, looks) => line(a) === line(b) && (!looks || a.looks.join("|") === b.looks.join("|"));
/** One version, from the beginning. Gives what there is to see after each step. With `like`: stops at the first difference. */
export async function play(steps, page, api, like, looks, next) {
  const w = new World(page, api), views = []; w.next = next;
  try {
    await w.open(); views.push(view(w)); if (like && !same(like[0], views[0], looks)) return { views, at: 0 };
    for (let i = 0; i < steps.length; i++) {
      if (!(await act(w, steps[i]))) return { views, missing: i + 1 };
      views.push(view(w)); if (like && !same(like[i + 1], views[i + 1], looks)) return { views, at: i + 1 };
    }
    return { views };
  } finally { w.close(); }
}
/** The same steps in both. `at`: after how many steps they are different. */
export async function replay(steps, pages, api, looks) {
  const a = await play(steps, pages[0], api); if (a.missing) return { gone: true };
  const b = await play(steps, pages[1], api, a.views, looks), at = b.at ?? b.missing;
  return at == null ? { views: a.views } : { at, missing: b.missing != null, v: [a.views[at], b.views[at] ?? b.views[at - 1]], views: a.views };
}
/** Leaves out all steps that are not needed to see it. */
export async function shorter(steps, pages, api, looks, until) {
  let best = steps;
  for (let size = Math.ceil(best.length / 2); size >= 1 && performance.now() < until; size = size > 1 ? Math.ceil(size / 2) : 0) for (let i = best.length - size; i >= 0 && performance.now() < until; i -= size) {
    const t = [...best.slice(0, i), ...best.slice(i + size)], r = await replay(t, pages, api, looks).catch(() => ({}));
    if (r.at != null) best = t.slice(0, r.at);
  }
  return best;
}
/** Which branches ran in this step, and how often about. */
function news(w, seen, side) {
  let fresh = 0;
  for (const t of w.tabs) { const c = t.win.__c; if (!c) continue; const old = t.counts ?? new Uint32Array(c.length); for (let i = 0, end = w.branches ?? c.length; i < end; i++) { let n = c[i] - old[i]; if (n > 0) { const k = `${side} ${i} ${n > 15 ? 6 : n > 7 ? 5 : n > 3 ? 4 : n}`; if (!seen.has(k)) seen.add(k), fresh++; } } t.counts = c.slice(0, w.branches ?? c.length); }
  return fresh;
}
/** A value that a form could like: by the kind of field and its name. */
const good = (n, r, words) => { const pick = (l) => l[Math.floor(r() * l.length)], about = `${n.type} ${name(n)} ${n.name} ${n.placeholder}`.toLowerCase(), space = (t) => (r() < 0.15 ? ` ${t} ` : t), some = (usual, more) => pick(r() < 0.65 || !more.length ? usual : more);
  if (n.type === "date") return pick(DATES.slice(0, 3)); if (n.type === "time") return pick(["09:00", "17:30"]); if (/mail/.test(about)) return space("ada@example.com");
  if (/number|range/.test(n.type) || /\b(amount|price|cost|miles|minutes|count|how many|quantity|limit|max)\b/.test(about)) return some(["1", "2", "3", "10", "12.50", "19.99"], words.numbers);
  if (/phone|account|iban|card|zip|code|number/.test(about) || /numeric|decimal/.test(n.inputMode)) return space(some(["12345678", "0123456789", "12"], [...words.numbers, ...words.texts]));
  return space(some(["Tea", "Milk", "Ada Lovelace", "Lunch"], [...words.texts, "12345678", "12"])); };
/** Fills in a whole form and sends it: one of the buttons, with all fields that stand near it. What is there already and has no mistake mostly stays. */
function form(w, r, words) {
  const all = acts(w.tabs[w.on].win, w.tabs[w.on]), buttons = all.filter((a) => a.what === "click" && a.el.localName === "button"); if (!buttons.length) return [];
  const sends = buttons.filter((a) => a.el.form && a.el.type === "submit"), list = sends.length && r() < 0.6 ? sends : buttons, { el, ...button } = list[Math.floor(r() * list.length)]; let box = el.form ?? el.parentNode; while (box?.parentNode && box.parentNode.nodeType === 1 && !all.some((a) => /type|choose/.test(a.what) && box.contains(a.el))) box = box.parentNode;
  const inside = all.filter((a) => box.contains?.(a.el)).slice(0, 16), steps = [], fine = (n) => n.value && n.getAttribute("aria-invalid") !== "true" && r() < 0.7;
  for (const { el: n, ...a } of inside) if (a.what === "type") fine(n) || steps.push({ ...a, text: good(n, r, words) }); else if (a.what === "choose") r() < 0.5 && steps.push({ ...a, index: Math.floor(r() * n.options.length) }); else if (/checkbox|radio/.test(n.type) && r() < 0.5) steps.push(a);
  if (r() < 0.2) button.twice = true;
  return [...steps, button];
}
/** What is wrong in every app, whatever it is for. Without an old version to compare with. */
export function rules(w, step, v) {
  const bad = v.said.filter((x) => /^(ERROR|LEAVES)/.test(x) && !/\[jods\].*(is not saved on|has a damaged line)/.test(x)), // the player has filled or damaged it
    sent = v.said.filter((x) => x.startsWith("SENDS"));
  for (const x of v.lines) if (/\b(NaN|undefined|null|Infinity|Invalid Date)\b|\[object \w+\]/.test(x) && !/^field|^choice/.test(x)) bad.push(`SHOWS ${x}`);
  if (step?.twice && new Set(sent).size < sent.length) bad.push(`SENDS TWICE ${sent[0].slice(6)}`);
  if (step?.what === "type" && step.text && !step.key) { const tab = w.tabs[w.on], n = acts(tab.win, tab).find((a) => a.what === "type" && a.el === w.field)?.el; if (!w.field?.isConnected) bad.push(`THE FIELD IS GONE while somebody types in "${step.name}"`); else if (n && w.field.matches("input,textarea") && !(tab.win.document.activeElement === n || n.getRootNode().activeElement === n)) bad.push(`THE FOCUS IS GONE while somebody types in "${step.name}"`); }
  return bad;
}
/** How a session begins: often where another one reached something new. */
function beginning(memory, api, r) {
  const pick = (l) => [0, 1, 2].map(() => l[Math.floor(r() * l.length)]).sort((a, b) => a.used - b.used)[0], slow = api && r() < 0.3 ? [{ what: "net", to: "slow" }] : [], from = memory.starts.length && r() < 0.8;
  if (!from) return slow; const s = pick(memory.starts); s.used++; return [...slow, ...s.steps];
}
/** What a step did: what was on the page before, and what is there after it. `all` keeps the shortest way to each kind of effect. */
function tell(all, steps, a, b) {
  const s = steps.at(-1), d = diff(a, b), own = (x) => !/^(field|choice|slider|checkbox|radio|button|link|tab) /.test(x) || !x.includes(`"${s.name}"`), still = (x) => x.replace(/ caret \d+| FOCUS/g, ""), A = d.before.map(still), B = d.now.map(still), gone = A.filter((x) => !B.includes(x)), come = B.filter((x) => !A.includes(x));
  if ((!gone.length && !come.length) || (s.what === "type" && !gone.some(own) && !come.some(own))) return; // the text is in the field: nobody needs to read that
  const kind = [...gone.map((x) => "-" + plainly(x, steps)), ...come.map((x) => "+" + plainly(x, steps))].sort().join(), old = all.get(kind);
  if (old ? old.steps.length > steps.length : all.size < 30) all.set(kind, { kind, steps: [...steps], gone, come });
}
/** Which of these places ran in the last step */
const ranNow = (w, places) => places.filter((i) => w.tabs.some((t) => t.win.__c?.[i] > (t.counts?.[i] ?? 0)));
const get = (map, key, make) => map.get(key) ?? map.set(key, make()).get(key);
/** A new session. It begins with `start`, and then looks for something new to do. */
async function session(page, api, r, memory, side, start, more, words, branches) {
  const w = new World(page, api), steps = [], views = []; w.branches = branches; let reached = 0;
  const go = async (s, known) => { if (!(await act(w, s))) return; steps.push(s); const v = view(w); views.push(v); if (memory.stories && (s.name || s.what === "press")) tell(get(memory.stories, `${s.what} ${s.key ?? ""} ${plainly(s.name ?? s.key, steps)}`, () => new Map()), steps, views.at(-2), v); let close = false; if (memory.watch) memory.steps = (memory.steps ?? 0) + 1; for (const i of memory.watch ? ranNow(w, memory.watch) : []) { const at = get(memory.lines, i, () => ({ runs: 0, all: new Map() })); at.runs++; if (at.runs < 5 || at.runs < memory.steps * 0.3) close = true; tell(at.all, steps, views.at(-2), v); } if (close && memory.near?.last) memory.near.set(memory.near.last, (memory.near.get(memory.near.last) ?? 0) + 1); if (memory.rules) for (const x of rules(w, s, v)) { const k = x.replace(/\d+/g, "#"); if (!memory.rules.has(k)) memory.rules.set(k, { rule: x, steps: [...steps] }); } const n = news(w, memory.seen, side); if (n && !known) memory.starts.push({ steps: [...steps], used: 0 }), (reached += n); };
  try {
    await w.open(); views.push(view(w)); news(w, memory.seen, side);
    for (const s of start) await go(s, true);
    for (const end = steps.length + more; steps.length < end; ) { if (r() < 0.12) for (const s of form(w, r, words)) await go(s); else { if (memory.near) memory.near.last = undefined; await go(choose(w, r, memory.used, words, memory.near)); } }
    return { steps, views, reached };
  } finally { w.close(); }
}
/** Two versions, until `time` is over. New steps are looked for in both, by turns. */
export async function compare({ pages, api, words, seed = 1, time = 10000, looks = true, first = true, branches = [] }) {
  const memory = { used: new Map(), seen: new Set(), starts: [] }, found = [], begin = performance.now(); let n = 0, sessions = 0;
  while (performance.now() - begin < time) {
    const r = dice(seed * 7919 + sessions * 104729 + 1), side = sessions % 2, two = side ? [...pages].reverse() : pages; sessions++;
    const start = beginning(memory, api, r);
    const a = await session(two[0], api, r, memory, side, start, 6 + Math.floor(r() * 18), words, branches[side]); n += a.steps.length;
    const b = await play(a.steps, two[1], api, a.views, looks), at = b.at ?? b.missing; if (at == null) continue;
    const took = performance.now() - begin, short = await shorter(a.steps.slice(0, at), two, api, looks, performance.now() + 15000), end = await replay(short, two, api, looks), v = end.v ?? [a.views[at], b.views[at] ?? b.views[at - 1]], was = end.at == null ? undefined : side ? [...end.v].reverse() : end.v;
    found.push({ steps: short, long: at, side, took: Math.round(took), sessions, n, ...(was ? { missing: end.missing, ...diff(...was), onlyLooks: !end.missing && line(was[0]) === line(was[1]) } : { lost: true, at, ...diff(...v) }) });
    if (first) break;
  }
  return { sessions, steps: n, took: Math.round(performance.now() - begin), found, starts: memory.starts.length, ran: [0, 1].map((s) => [...new Set([...memory.seen].filter((k) => /^\d \d+ \d$/.test(k) && k.startsWith(s + " ")).map((k) => +k.split(" ")[1]))]) };
}
/** A line without what somebody has typed, and without its numbers: one mistake should be told once, not for every name and price. */
const plainly = (x, steps) => { let t = x; for (const w of [...new Set(steps.map((s) => s.text?.trim()).filter((w) => w?.length > 1 && !/^[-\d.,:]+$/.test(w)))].sort((a, b) => b.length - a.length)) t = t.replaceAll(w, "…"); return t.replace(/ caret \d+/, " caret").replace(/\d+/g, "#").replace(/(…|#)([ ,.:|]*(…|#))+/g, "$1"); };
/** What is different, as patterns. */
function delta(a, b, steps) {
  const d = diff(a, b), out = new Map(); for (const x of d.before) out.set("- " + plainly(x, steps), x); for (const x of d.now) out.set("+ " + plainly(x, steps), x);
  if (!out.size && line(a) !== line(b)) out.set("order", "the order"); if (!out.size) a.looks.forEach((l, i) => l !== b.looks[i] && out.set("~ " + plainly(a.lines[i], steps), a.lines[i]));
  return out;
}
/** What has another name now: one button for one button, one field for one field. Gives [[old, new]] */
const CONTROL = /^(button|link|field|choice|checkbox|radio|slider|tab|menuitem|option|switch) "(.*?)"(?= |$)/;
function renames(a, b) {
  const d = diff(a, b), of = (lines, others) => { const out = {}, there = new Set(others.map((x) => x.match(CONTROL)?.[2])); for (const x of lines) { const m = x.match(CONTROL); if (m && !there.has(m[2]) && !out[m[1]]?.includes(m[2])) (out[m[1]] ??= []).push(m[2]); } return out; };
  const gone = of(d.before, b.lines), come = of(d.now, a.lines); return Object.keys(gone).flatMap((k) => (come[k]?.length === gone[k].length ? gone[k].map((x, i) => [x, come[k][i]]) : []));
}
/** Only the focus or the caret is at another place: true, but hard to understand when there is more */
const still = (x) => x.slice(1).replace(/ caret( #)?| FOCUS/g, ""), weak = (keys) => { const all = [...keys]; return all.length > 0 && all.every((k) => /^[-+] /.test(k) && all.some((o) => o[0] !== k[0] && /^[-+] /.test(o) && still(o) === still(k))); };
/** All kinds of differences between two versions, each with the shortest way to see it. */
export async function differences({ pages, api, words, seed = 1, time = 20000, branches = [], most = 12, watch, enough = Infinity, tidy = true }) { // enough: after this time one difference is enough
  const memory = { used: new Map(), seen: new Set(), starts: [], rules: new Map(), watch, lines: new Map(), near: new Map() }, old = new Map(), known = new Set(), causes = new Set(), found = [], begin = performance.now(); let n = 0, sessions = 0;
  const told = (k, x) => known.has(k) || known.has(k[0] + " " + plainly(x, []));
  // A new name is told once. After that the old name counts as the new one, so what hides behind it is found too
  const names = new Map(), back = new Map(), named = (v) => (names.size ? { ...v, lines: v.lines.map((l) => l.replace(CONTROL, (x, kind, n) => (names.has(n) ? `${kind} "${names.get(n)}"` : x))) } : v);
  // It is only a new name if the old one is nowhere in the new version, and the new one nowhere in the old
  const met = [new Set(), new Set()], forget = (x) => { back.delete(names.get(x)); names.delete(x); }, meet = (side, v) => { for (const l of v.lines) { const n = l.match(CONTROL)?.[2]; if (n == null || met[side].has(n)) continue; met[side].add(n); if (side ? names.has(n) : back.has(n)) forget(side ? n : back.get(n)); } };
  // Plays `steps` in both, and gives the first difference that is not known yet
  const look = async (steps, side, views, wanted) => {
    const w = new World(pages[1 - side], api), first = views ? undefined : (await play(steps, pages[side], api)); if (first?.missing) return; const mine = views ?? first.views;
    let apart = 0; const other = side ? back : names; try { await w.open(); for (let i = 0; i <= steps.length; i++) {
      if (i && !(await act(w, steps[i - 1])) && !(other.has(steps[i - 1].name) && (await act(w, { ...steps[i - 1], name: other.get(steps[i - 1].name) })))) { const s = steps[i - 1], k = `${side ? "+" : "-"} can ${s.what} ${plainly(s.name ?? "", steps)}`; if (wanted ? wanted.has(k) : !known.has(k)) return { at: i, patterns: new Map([[k, `${s.what} "${s.name}"`]]), only: side }; return; }
      const v = view(w); meet(side, mine[i]); meet(1 - side, v); const [a, b] = side ? [v, mine[i]] : [mine[i], v], d = delta(named(a), b, steps);
      // After a known difference that is more than something added, everything else is probably only its consequence. Unless it is there from the beginning
      if (!wanted && i && [...d.keys()].some((k) => causes.has(k))) return;
      const faint = weak(d.keys()); for (const [k, x] of d) if (wanted ? !wanted.has(k) : told(k, x)) d.delete(k);
      if (d.size) return { at: i, patterns: d, a, b, faint };
      if (!apart && v.data !== mine[i].data) { apart = i || -1; } // -1: another format, that says nothing
    } return apart > 0 ? { hint: apart } : undefined; } finally { w.close(); }
  };
  // The page looks the same, but other data is saved: what would somebody see after one or two more steps?
  const hints = new Map(); let spent = 0; const next = async (steps, side, r) => {
    const s = steps.at(-1), k = `${s.what} ${s.name ?? ""}`, tries = (hints.get(k) ?? 0) + 1; if (HINTS < tries || spent > (performance.now() - begin) / 5 + 300) return; hints.set(k, tries); const from = performance.now();
    const w = new World(pages[side], api), can = []; try { await w.open(); for (const s of steps) await act(w, s); const tab = w.tabs[w.on]; for (const a of acts(tab.win, tab)) if (/click|choose/.test(a.what) && a.nth < 2) can.push({ what: a.what, name: a.name, nth: a.nth, ...(a.what === "choose" ? { index: 1 } : {}) }); } finally { w.close(); } can.push({ what: "reload" });
    try { for (const more of can) { const all = [...steps, more], x = await look(all, side); if (x?.patterns) return { ...x, steps: all }; } } finally { spent += performance.now() - from; }
  };
  // Takes steps away as long as the same difference is still there
  const less = async (best, last, side, patterns, ms) => { const end = performance.now() + ms;
    for (let size = Math.ceil(best.length / 2), again = true; size >= 1 && performance.now() < end; size = size > 1 ? Math.ceil(size / 2) : again ? 1 : 0) { again = false; for (let i = best.length - size; i >= 0 && performance.now() < end; i -= size) { const t = [...best.slice(0, i), ...best.slice(i + size)], x = await look(t, side, undefined, patterns); if (x?.patterns && (!x.faint || last?.faint)) (best = t.slice(0, x.at)), (last = x), (again = true), (i = Math.min(i, best.length)); } }
    return { best, last };
  };
  // A way may only get shorter if it still shows what is clear about the difference
  const clear = (patterns) => { const all = [...patterns], strong = all.filter(([k]) => !all.some(([o]) => o !== k && weak([o, k]))); return strong.length ? new Map(strong) : patterns; };
  const shown = (steps, last) => { const d = last.a && diff(named(last.a), last.b); if (d) { const only = (lines, sign) => lines.filter((x) => !told(`${sign} ${plainly(x, steps)}`, x) || last.patterns.has(`${sign} ${plainly(x, steps)}`)); d.before = only(d.before, "-"); d.now = only(d.now, "+"); } // what was told before is not told again
     return { steps, faint: last.faint, keys: [...last.patterns.keys()], ...(last.only != null ? { only: last.only ? "new" : "old", what: [...last.patterns.values()][0] } : { before: d.before, now: d.now, order: d.order && line(last.a) !== line(last.b), looks: line(last.a) === line(last.b) ? [...last.patterns.values()] : undefined }) }; };
  while (performance.now() - begin < (found.some((f) => !f.faint) ? Math.min(time, enough) : time) && found.length < most) {
    const r = dice(seed * 7919 + sessions * 104729 + 1), side = sessions++ % 2; const start = beginning(memory, api, r);
    const a = await session(pages[side], api, r, side ? memory : { ...memory, rules: old, watch: undefined }, side, start, 6 + Math.floor(r() * 18), words, branches[side]); n += a.steps.length;
    let bad = await look(a.steps, side, a.views); if (bad?.hint) bad = await next(a.steps.slice(0, bad.hint), side, r); if (!bad?.patterns) continue;
    const { best, last } = await less((bad.steps ?? a.steps).slice(0, bad.at), bad, side, clear(bad.patterns), tidy ? 4000 : 500);
    for (const [k, x] of [...bad.patterns, ...last.patterns]) known.add(k).add(k[0] + " " + plainly(x, [])); // also as it is: somebody may type a word that is on the page anyway
    const text = shown(best, last), fresh = last.a ? renames(named(last.a), last.b).filter(([x, y]) => !met[1].has(x) && !met[0].has(y)) : []; for (const [x, y] of fresh) names.set(x, y), back.set(y, x);
    const signs = new Set([...last.patterns.keys()].map((k) => k[0])), mild = last.patterns.size <= 2 || (fresh.length && last.patterns.size <= 2 * fresh.length + 2); if (!mild && best.length && last.only == null && !last.faint && (signs.has("o") || (signs.has("+") && signs.has("-")))) for (const k of last.patterns.keys()) causes.add(k);
    found.push({ ...text, took: Math.round(performance.now() - begin), again: [side, clear(bad.patterns)] });
  }
  // A long way is hard to follow: what is still long gets more time, the longest first
  const end = performance.now() + (tidy ? Math.min(time, 15000) : 0); for (const f of [...found].sort((x, y) => y.steps.length - x.steps.length)) { const [side, patterns] = f.again; delete f.again; if (f.steps.length < 5 || performance.now() > end) continue; const { best, last } = await less(f.steps, f.faint && { faint: true }, side, patterns, end - performance.now()); if (last?.patterns) Object.assign(f, shown(best, last)); }
  const empty = (f) => !f.what && !f.looks && !f.order && !f.before.length && !f.now.length; // only a consequence of what was told before
  const strong = found.filter((f) => !f.faint && !empty(f)), last = (f) => f.steps.at(-1)?.name; found.splice(0, Infinity, ...strong, ...found.filter((f) => f.faint && !empty(f) && !strong.some((s) => last(s) === last(f))));
  for (const k of old.keys()) memory.rules.delete(k);
  // Does the old version do the same after the same steps? Then it is not new
  for (const [k, { steps }] of [...memory.rules].slice(0, 12)) { const w = new World(pages[0], api), all = new Set(); try { await w.open(); for (const s of steps) { if (!(await act(w, back.has(s.name) ? { ...s, name: back.get(s.name) } : s))) break; for (const x of rules(w, s, view(w))) all.add(x.replace(/\d+/g, "#")); } } finally { w.close(); } if (all.has(k)) memory.rules.delete(k); }
  return { found, lines: [...memory.lines].map(([place, { runs, all }]) => ({ place, runs, effects: [...all.values()] })), sessions, steps: n, rules: [...memory.rules.values()].map((x) => ({ ...x, steps: x.steps })), ran: [0, 1].map((s) => [...new Set([...memory.seen].filter((k) => /^\d \d+ \d$/.test(k) && k.startsWith(s + " ")).map((k) => +k.split(" ")[1]))]) };
}
/** A shared app: several people with bad lines. When all are online again, and after a reload, they have to see the same. */
export async function people({ page, server, count = 2, words, seed = 1, time = 10000, length = 30 }) {
  const begin = performance.now(), used = new Map(), wrong = (w) => w.said.find((x) => /^(DIFF|ERROR)/.test(x) && !/\[jods\].*(is not saved on|has a damaged line)/.test(x)); let n = 0, sessions = 0;
  const run = async (steps) => { const w = new World(page, undefined, { people: count, server }); try { await w.open(); for (const s of [...steps, { what: "calm" }]) { await act(w, s); const bad = wrong(w); if (bad) return bad; } } finally { w.close(); } };
  while (performance.now() - begin < time) {
    const r = dice(seed * 7919 + sessions++ * 104729 + 1), w = new World(page, undefined, { people: count, server }), steps = []; let bad;
    try { await w.open(); while (steps.length < length && !bad) { const list = r() < 0.15 ? form(w, r, words) : [choose(w, r, used, words)]; for (const s of list) { steps.push(s); n++; await act(w, s); bad ||= wrong(w); } } await act(w, { what: "calm" }); bad ||= wrong(w); } finally { w.close(); }
    if (!bad) continue;
    const took = Math.round(performance.now() - begin); let best = steps; for (let size = Math.ceil(best.length / 2), end = performance.now() + 15000; size >= 1 && performance.now() < end; size = size > 1 ? Math.ceil(size / 2) : 0) for (let i = best.length - size; i >= 0 && performance.now() < end; i -= size) { const t = [...best.slice(0, i), ...best.slice(i + size)]; if (await run(t)) best = t; }
    return { sessions, steps: n, took, first: bad, bad: await run(best), best };
  }
  return { sessions, steps: n };
}
/** What is there when the page opens: an app that does not start is the same before and after every change. */
export async function first(page, api) { const w = new World(page, api); await w.open(); const r = { lines: see(w.tabs[0].win).lines, said: [...w.said], acts: acts(w.tabs[0].win, w.tabs[0]).length }; w.close(); return r; }
/** What can be done in this app, and what it does. Nobody has written it. */
export async function manual({ page, api, words, seed = 1, time = 10000, branches }) {
  const memory = { used: new Map(), seen: new Set(), starts: [], stories: new Map() }, begin = performance.now(); let n = 0, sessions = 0;
  while (performance.now() - begin < time) { const r = dice(seed * 7919 + sessions++ * 104729 + 1); n += (await session(page, api, r, memory, 0, beginning(memory, api, r), 6 + Math.floor(r() * 18), words, branches)).steps.length; }
  return { steps: n, sessions, stories: [...memory.stories].filter(([, all]) => all.size).map(([key, all]) => ({ key, effects: [...all.values()].sort((a, b) => a.steps.length - b.steps.length) })) };
}
/** One version alone: what breaks a rule. */
export async function alone({ page, api, words, seed = 1, time = 10000, branches }) {
  const memory = { used: new Map(), seen: new Set(), starts: [], rules: new Map() }, begin = performance.now(); let n = 0, sessions = 0;
  while (performance.now() - begin < time) { const r = dice(seed * 7919 + sessions++ * 104729 + 1); let start = []; if (memory.starts.length && r() < 0.75) start = memory.starts[Math.floor(r() * memory.starts.length)].steps; n += (await session(page, api, r, memory, 0, start, 6 + Math.floor(r() * 18), words, branches)).steps.length; }
  const found = [...memory.rules.values()].slice(0, 12);
  for (const f of found) { const has = async (steps) => { const w = new World(page, api); try { await w.open(); let v; for (const s of steps) if (!(await act(w, s))) return false; else v = rules(w, s, view(w)); return v?.some((x) => x.replace(/\d+/g, "#") === f.rule.replace(/\d+/g, "#")); } finally { w.close(); } }; f.again = await has(f.steps); const end = performance.now() + 4000; for (let size = Math.ceil(f.steps.length / 2); f.again && size >= 1 && performance.now() < end; size = size > 1 ? Math.ceil(size / 2) : 0) for (let i = f.steps.length - 1 - size; i >= 0 && performance.now() < end; i -= size) { const t = [...f.steps.slice(0, i), ...f.steps.slice(i + size)]; if (await has(t)) f.steps = t; } }
  return { found, sessions, steps: n, ran: [...new Set([...memory.seen].filter((k) => /^\d \d+ \d$/.test(k)).map((k) => +k.split(" ")[1]))] };
}
/** Somebody used the old version, and then gets the new one: is it the same as if it had always been the new one? */
export async function update({ pages, api, words, seed = 1, time = 8000, branches = [] }) {
  const memory = { used: new Map(), seen: new Set(), starts: [] }, begin = performance.now(); let sessions = 0;
  while (performance.now() - begin < time) {
    const r = dice(seed * 7919 + sessions++ * 104729 + 1); let start = []; if (memory.starts.length && r() < 0.6) start = memory.starts[Math.floor(r() * memory.starts.length)].steps;
    const a = await session(pages[0], api, r, memory, 0, start, 4 + Math.floor(r() * 12), words, branches[0]), two = async (steps) => { const all = [...steps, { what: "update" }], old = await play(all, pages[0], api, undefined, false, pages[1]), own = await play(all, pages[1], api, undefined, false); return !old.missing && !own.missing && !same(old.views.at(-1), own.views.at(-1)) && { old: old.views.at(-1), own: own.views.at(-1), before: own.views.at(-2) }; };
    let bad = await two(a.steps); if (!bad) continue;
    let best = a.steps; for (let size = Math.ceil(best.length / 2), end = performance.now() + 8000; size >= 1 && performance.now() < end; size = size > 1 ? Math.ceil(size / 2) : 0) for (let i = best.length - size; i >= 0; i -= size) { const t = [...best.slice(0, i), ...best.slice(i + size)], b = await two(t); if (b) (best = t), (bad = b); }
    return { sessions, steps: best, took: Math.round(performance.now() - begin), ...diff(bad.own, bad.old) };
  }
  return { sessions };
}
Object.assign(window, { first, manual, people, differences, form, alone, update, rules, compare, replay, play, session, shorter, World, view, act, choose, dice, see, acts, ready: true });
