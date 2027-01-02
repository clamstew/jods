// Plays with one app, or with two versions of it side by side.
import { World } from "./world.js";
import { see, acts, name } from "./see.js";
export const dice = (seed) => () => (seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff;
const WORDS = ["Tea", "Milk", "tea", " Milk ", "", "Milk", "<b>x</b>", "a", "Ada Lovelace", "ada@example.com", "😀 ok"], NUMBERS = ["1", "2", "0", "-1", "2.5", "10", "3", "1000", "", "40", "12"], DATES = ["2027-03-10", "2027-03-09", "2027-03-11", "2026-12-31", ""];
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
  else if (step.what === "press") { const to = win.document.activeElement ?? win.document.body, more = { bubbles: true, cancelable: true, composed: true, key: step.key, ctrlKey: !!step.ctrl, metaKey: false, shiftKey: !!step.shift }; to.dispatchEvent(new win.KeyboardEvent("keydown", more)); to.dispatchEvent(new win.KeyboardEvent("keyup", more)); }
  else {
    const n = acts(win, tab).find((a) => a.what === step.what && a.name === step.name && a.nth === step.nth)?.el;
    if (!n) return false;
    w.field = n; const fire = (type, Kind = "MouseEvent", more = {}, to = n) => to.dispatchEvent(new win[Kind](type, { bubbles: true, cancelable: true, composed: true, ...more }));
    const leave = () => { const t = tab.typing; if (t && t.el !== n) { tab.typing = undefined; if (t.el.isConnected && t.was !== t.el.value) fire("change", "Event", {}, t.el); } };
    leave(); if (n.focus && n.matches("button,a,input,select,textarea,[tabindex],summary")) n.focus(); else win.document.activeElement?.blur?.();
    if (step.what === "click" || step.what === "dblclick") {
      fire("pointerdown", "PointerEvent", { button: 0, buttons: 1 }); fire("mousedown"); fire("pointerup", "PointerEvent", { button: 0 }); fire("mouseup");
      n.click(); if (step.twice && n.isConnected) n.click(); if (step.what === "dblclick") fire("dblclick");
    } else if (step.what === "type") {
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
      const r = n.getBoundingClientRect(), p = ([x, y]) => ({ clientX: r.left + x * r.width, clientY: r.top + y * r.height, button: 0, buttons: 1, pointerId: 1, isPrimary: true });
      if (n.draggable === true) { const data = new win.DataTransfer(), to = acts(win, tab).filter((a) => a.what === "drag")[step.to]?.el ?? n; for (const [t, e] of [["dragstart", n], ["dragenter", to], ["dragover", to], ["drop", to], ["dragend", n]]) fire(t, "DragEvent", { dataTransfer: data }, e); }
      else { fire("pointerdown", "PointerEvent", p(step.points[0])); fire("mousedown", "MouseEvent", p(step.points[0])); await w.settle(); for (const x of step.points.slice(1)) fire("pointermove", "PointerEvent", p(x)), fire("mousemove", "MouseEvent", p(x)); if (!step.open) fire("pointerup", "PointerEvent", { ...p(step.points.at(-1)), buttons: 0 }), fire("mouseup", "MouseEvent", p(step.points.at(-1))); }
    }
  }
  await w.settle(); await w.pass(PAUSE); window.onStep?.();
  return true;
}
/** All that somebody sees and hears after a step. In the other tab too */
export const view = (w) => { const all = w.tabs.map((t) => see(t.win)); return { lines: all.flatMap((v, i) => (i ? ["— other tab —", ...v.lines] : v.lines)), looks: all.flatMap((v, i) => (i ? ["", ...v.looks] : v.looks)), said: [...w.said] }; };

const plain = (s) => s.replace(/\d+/g, "#").slice(0, 30);
/** Chooses the next step: what was done seldom comes more often. used: how often each was done, in all sessions. */
export function choose(w, r, used, words) {
  const tab = w.tabs[w.on], all = acts(tab.win, tab).map((a) => ({ ...a, key: `${a.what} ${plain(a.name)} ${Math.min(a.nth, 2)}` }));
  const extra = [{ what: "wait", ms: [200, 1000, 5000, 30000, 61000, 180000][Math.floor(r() * 6)] }, { what: "reload" }, ...(w.people ? [{ what: "person" }, { what: "person" }, { what: "net", to: ["ok", "ok", "slow", "offline"][Math.floor(r() * 4)] }, { what: "server", to: w.away ? "back" : "away" }] : [{ what: "tab" }]), ...(w.api ? [{ what: "net", to: ["ok", "slow", "slow", "broken", "offline"][Math.floor(r() * 5)] }] : []), { what: "full" }, { what: "damage" }, ...(["keydown", "keyup"].some((t) => tab.seen.get(tab.win)?.has(t)) ? KEYS.map((k) => ({ what: "press", ...k, key2: k.key + (k.ctrl ? "ctrl" : "") })) : [])].map((e) => ({ ...e, step: e, key: e.what + (e.to ?? e.key2 ?? ""), w: /full|damage/.test(e.what) ? 0.05 : 0.25 }));
  const list = [...all, ...extra], weight = (a) => (a.w ?? 1) / (1 + (used.get(a.key) ?? 0)) ** 0.7 + (a.w ?? 1) * 0.02; let x = r() * list.reduce((n, a) => n + weight(a), 0), a = list[0];
  for (const l of list) if ((x -= weight(l)) <= 0) { a = l; break; }
  used.set(a.key, (used.get(a.key) ?? 0) + 1);
  const { el, key, w: _, step: own, key2: __, ...rest } = a, step = own ? { ...own } : rest, pick = (l) => l[Math.floor(r() * l.length)];
  if (step.what === "click" && r() < 0.1) step.twice = true;
  if (step.what === "choose") step.index = Math.floor(r() * 12);
  if (step.what === "drag") { step.to = Math.floor(r() * 9); step.points = [0, 1, 2].map(() => [Math.round(r() * 100) / 100, Math.round(r() * 100) / 100]); if (r() < 0.1) step.open = true; }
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
export async function play(steps, page, api, like, looks, next, states) {
  const w = new World(page, api), views = []; w.next = next; let hot;
  try {
    await w.open(); views.push(view(w)); if (like && !same(like[0], views[0], looks)) return { views, at: 0 };
    for (let i = 0; i < steps.length; i++) {
      if (!(await act(w, steps[i]))) return { views, missing: i + 1 };
      views.push(view(w)); if (like && !same(like[i + 1], views[i + 1], looks)) return { views, at: i + 1 };
      if (states && hot == null && state(w).values !== states[i + 1]) hot = i + 1;
    }
    return { views, hot };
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
/** The state of an app. values: all that is in its stores, without names and places. shape: what kind of state it is, without names, texts and how many exactly. */
function state(w) {
  const values = [], kind = (x) => { if (x === null || typeof x === "boolean") return values.push(x), String(x); if (typeof x === "number") return values.push(x), x === 0 ? "0" : x < 0 ? "-" : "n"; if (typeof x === "string") return values.push(x), x ? "s" : "''"; if (Array.isArray(x)) { const all = x.map(kind); return `[${[...new Set(all)].sort()}${all.length > 2 ? "+" : all.length}]`; } if (x && typeof x === "object") return `{${Object.keys(x).map((k) => k.length > 14 || /\d/.test(k) ? kind(x[k]) : k + kind(x[k]))}}`; return ""; };
  let shape = ""; for (const t of w.tabs) try { shape += (t.win.__stores ?? []).slice(0, 12).map((s) => { const big = Object.values(s).some((v) => Array.isArray(v) && v.length > 300); return big ? "" : kind(s); }); } catch {}
  return { values: values.map(String).sort().join("|"), shape };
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
  if (/number|range/.test(n.type) || /\b(amount|price|cost|miles|minutes|count|how many|quantity|limit|max)\b/.test(about)) return some(["1", "2", "3", "10", "12.50"], words.numbers);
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
const warm = (memory, steps, hot) => hot && memory.hot.length < 200 && memory.hot.push({ steps: steps.slice(0, hot), used: 0 });
/** How a session begins: often where another one reached something new. hot: there the states of both versions are different, and nobody can see it yet. */
function beginning(memory, api, r) {
  const pick = (l) => [0, 1, 2].map(() => l[Math.floor(r() * l.length)]).sort((a, b) => a.used - b.used)[0], slow = api && r() < 0.3 ? [{ what: "net", to: "slow" }] : [], from = memory.hot?.length && r() < 0.4 ? memory.hot : memory.starts.length && r() < 0.8 ? memory.starts : undefined;
  if (!from) return slow; const s = pick(from); s.used++; return [...slow, ...s.steps];
}
/** What an action does: what is on the page before and after it. Up to three different effects of each action, each with the shortest way to it. */
function tell(stories, steps, a, b) {
  const s = steps.at(-1); if (!s.name && s.what !== "press") return;
  const d = diff(a, b), own = (x) => !/^(field|choice|slider|checkbox|radio|button|link|tab) /.test(x) || !x.includes(`"${s.name}"`), still = (x) => x.replace(/ caret \d+| FOCUS/g, ""), A = d.before.map(still), B = d.now.map(still), gone = A.filter((x) => !B.includes(x)), come = B.filter((x) => !A.includes(x));
  if (s.what === "type" && !gone.filter(own).length && !come.filter(own).length) return; // the text is in the field: nobody needs to read that
  const key = `${s.what} ${s.key ?? ""} ${plainly(s.name ?? s.key, steps)}`, kind = [...gone.map((x) => "-" + plainly(x, steps)), ...come.map((x) => "+" + plainly(x, steps))].sort().join(), all = stories.get(key) ?? stories.set(key, new Map()).get(key), old = all.get(kind);
  if (old ? old.steps.length > steps.length : all.size < 12) all.set(kind, { steps: [...steps], gone, come });
}
/** A new session. It begins with `start`, and then looks for something new to do. */
async function session(page, api, r, memory, side, start, more, words, branches) {
  const w = new World(page, api), steps = [], views = [], states = []; w.branches = branches; let reached = 0;
  const go = async (s, known) => { if (!(await act(w, s))) return; steps.push(s); const v = view(w); views.push(v); if (memory.stories) tell(memory.stories, steps, views.at(-2), v); if (memory.rules) for (const x of rules(w, s, v)) { const k = x.replace(/\d+/g, "#"); if (!memory.rules.has(k)) memory.rules.set(k, { rule: x, steps: [...steps] }); } const n = news(w, memory.seen, side); const now = state(w), other = `${side} ${now.shape}`; states.push(now.values); const fresh = !memory.seen.has(other); if (fresh) memory.seen.add(other); if ((n || fresh) && !known && memory.starts.length < 600) memory.starts.push({ steps: [...steps], used: 0 }), (reached += n); };
  try {
    await w.open(); views.push(view(w)); states.push(state(w).values); news(w, memory.seen, side);
    for (const s of start) await go(s, true);
    for (const end = steps.length + more; steps.length < end; ) { if (r() < 0.12) for (const s of form(w, r, words)) await go(s); else await go(choose(w, r, memory.used, words)); }
    return { steps, views, reached, states };
  } finally { w.close(); }
}
/** Two versions, until `time` is over. New steps are looked for in both, by turns. */
export async function compare({ pages, api, words, seed = 1, time = 10000, looks = true, first = true, branches = [] }) {
  const memory = { used: new Map(), seen: new Set(), starts: [], hot: [] }, found = [], begin = performance.now(); let n = 0, sessions = 0;
  while (performance.now() - begin < time) {
    const r = dice(seed * 7919 + sessions * 104729 + 1), side = sessions % 2, two = side ? [...pages].reverse() : pages; sessions++;
    const start = beginning(memory, api, r);
    const a = await session(two[0], api, r, memory, side, start, 6 + Math.floor(r() * 18), words, branches[side]); n += a.steps.length;
    const b = await play(a.steps, two[1], api, a.views, looks, undefined, a.states), at = b.at ?? b.missing; if (at == null) { warm(memory, a.steps, b.hot); continue; }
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
/** All kinds of differences between two versions, each with the shortest way to see it. */
export async function differences({ pages, api, words, seed = 1, time = 20000, branches = [], most = 12 }) {
  const memory = { used: new Map(), seen: new Set(), starts: [], hot: [], rules: new Map(), stories: new Map() }, old = new Map(), known = new Set(), causes = new Set(), found = [], begin = performance.now(); let n = 0, sessions = 0;
  // Plays `steps` in both, and gives the first difference that is not known yet
  const look = async (steps, side, views, wanted, states) => { let hot;
    const w = new World(pages[1 - side], api), first = views ? undefined : (await play(steps, pages[side], api)); if (first?.missing) return; const mine = views ?? first.views;
    try { await w.open(); for (let i = 0; i <= steps.length; i++) {
      if (i && !(await act(w, steps[i - 1]))) { const s = steps[i - 1], k = `${side ? "+" : "-"} can ${s.what} ${plainly(s.name ?? "", steps)}`; if (wanted ? wanted.has(k) : !known.has(k)) return { at: i, patterns: new Map([[k, `${s.what} "${s.name}"`]]), only: side }; return; }
      const v = view(w), [a, b] = side ? [v, mine[i]] : [mine[i], v], d = delta(a, b, steps);
      // After a known difference that is more than something added, everything else is probably only its consequence. Unless it is there from the beginning
      if (!wanted && i && [...d.keys()].some((k) => causes.has(k))) return;
      for (const k of d.keys()) if (wanted ? !wanted.has(k) : known.has(k)) d.delete(k);
      if (d.size) return { at: i, patterns: d, a, b };
      if (states && hot == null && state(w).values !== states[i]) hot = i;
    } if (states) warm(memory, steps, hot); } finally { w.close(); }
  };
  while (performance.now() - begin < time && found.length < most) {
    const r = dice(seed * 7919 + sessions * 104729 + 1), side = sessions++ % 2; const start = beginning(memory, api, r);
    const a = await session(pages[side], api, r, side ? memory : { ...memory, rules: old, stories: undefined }, side, start, 6 + Math.floor(r() * 18), words, branches[side]); n += a.steps.length;
    const bad = await look(a.steps, side, a.views, undefined, a.states); if (!bad) continue;
    let best = a.steps.slice(0, bad.at), last = bad; const end = performance.now() + 6000;
    for (let size = Math.ceil(best.length / 2), again = true; size >= 1 && performance.now() < end; size = size > 1 ? Math.ceil(size / 2) : again ? 1 : 0) { again = false; for (let i = best.length - size; i >= 0 && performance.now() < end; i -= size) { const t = [...best.slice(0, i), ...best.slice(i + size)], x = await look(t, side, undefined, bad.patterns); if (x) (best = t.slice(0, x.at)), (last = x), (again = true); } }
    for (const k of [...bad.patterns.keys(), ...last.patterns.keys()]) known.add(k);
    const signs = new Set([...last.patterns.keys()].map((k) => k[0])); if (best.length && last.only == null && (signs.has("o") || (signs.has("+") && signs.has("-")))) for (const k of last.patterns.keys()) causes.add(k);
    const d = last.a && diff(last.a, last.b); found.push({ steps: best, keys: [...last.patterns.keys()], ...(last.only != null ? { only: last.only ? "new" : "old", what: [...last.patterns.values()][0] } : { before: d.before, now: d.now, order: d.order && line(last.a) !== line(last.b), looks: line(last.a) === line(last.b) ? [...last.patterns.values()] : undefined }), took: Math.round(performance.now() - begin) });
  }
  for (const k of old.keys()) memory.rules.delete(k);
  for (const f of found) if (f.only === "new") f.stories = [...(memory.stories.get(`${f.steps.at(-1).what} ${f.steps.at(-1).key ?? ""} ${plainly(f.steps.at(-1).name ?? "", f.steps)}`)?.values() ?? [])].sort((a, b) => a.steps.length - b.steps.length).slice(0, 4);
  return { found, sessions, steps: n, rules: [...memory.rules.values()].map((x) => ({ ...x, steps: x.steps })), ran: [0, 1].map((s) => [...new Set([...memory.seen].filter((k) => /^\d \d+ \d$/.test(k) && k.startsWith(s + " ")).map((k) => +k.split(" ")[1]))]) };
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
/** What can be done in this app, and what it does. Nobody has written it. */
export async function manual({ page, api, words, seed = 1, time = 10000, branches }) {
  const memory = { used: new Map(), seen: new Set(), starts: [], stories: new Map() }, begin = performance.now(); let n = 0, sessions = 0;
  while (performance.now() - begin < time) { const r = dice(seed * 7919 + sessions++ * 104729 + 1); n += (await session(page, api, r, memory, 0, beginning(memory, api, r), 6 + Math.floor(r() * 18), words, branches)).steps.length; }
  return { steps: n, sessions, stories: [...memory.stories].map(([key, all]) => ({ key, effects: [...all.values()].sort((a, b) => a.steps.length - b.steps.length) })) };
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
Object.assign(window, { manual, people, differences, form, alone, update, rules, compare, replay, play, session, shorter, World, view, act, choose, dice, see, acts, ready: true });
