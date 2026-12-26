// node test/random.mjs [sessions] [first seed]: random programs on 2 and 3 peers, with everything that goes wrong on a line.
import { audit } from "./audit.mjs";
import { canon, json, lib, model, World } from "./world.mjs";
const runs = Number(process.argv[2]) || 1000, first = Number(process.argv[3]) || 1;
const start = () => ({
  items: [{ id: "a", name: "A", done: false, tags: ["x"] }, { id: "b", name: "B", done: false, tags: [] }],
  done: [], settings: { theme: "light", font: { size: 12 } }, notes: {}, days: {}, selected: null,
});
let token = 0;
const word = () => "w" + ++token;
const item = () => ({ id: "i" + ++token, name: word(), done: false, tags: [] });

/** What an app writes. Each of them is one or more lines that an agent would write. */
const writes = {
  push: (s) => { s.items.push(item()); },
  unshift: (s) => { s.items.unshift(item()); },
  insert: (s, p) => { s.items.splice(Math.floor(p() * (s.items.length + 1)), 0, item(), item()); },
  splice: (s, p) => { if (s.items.length) s.items.splice(Math.floor(p() * s.items.length), 1); },
  filter: (s, p) => { const one = any(s.items, p); s.items = s.items.filter((i) => i !== one); },
  move: (s, p) => { const one = any(s.items, p); if (!one) return; s.items.splice(s.items.indexOf(one), 1); s.items.splice(Math.floor(p() * (s.items.length + 1)), 0, one); },
  swap: (s, p) => { const n = s.items.length; if (n < 2) return; const a = Math.floor(p() * n), b = Math.floor(p() * n); [s.items[a], s.items[b]] = [s.items[b], s.items[a]]; },
  sort: (s) => { s.items.sort((a, b) => (a.name < b.name ? -1 : 1)); },
  reverse: (s) => { s.items = [...s.items].reverse(); },
  edit: (s, p) => { const one = any(s.items, p); if (one) one.name = word(); },
  toggle: (s, p) => { const one = any(s.items, p); if (one) one.done = word(); },
same: (s, p) => { const list = s.items.length ? any(s.items, p).tags : []; if (p() < 0.6) list.push("same"); else { const at = list.indexOf("same"); if (at >= 0) list.splice(at, 1); } },
  nest: (s, p) => { if (!s.items.length) return; const one = any(s.items, p); if (one.size && p() < 0.5) one.size.w = word(); else if (one.size && p() < 0.5) one.size.marks.push(word()); else one.size = { w: word(), marks: [] }; },
  none: (s, p) => { s.notes["n" + Math.floor(p() * 4)] = p() < 0.5 ? undefined : null; },
  // From here on only in the kind `mix`:
  nestCopy: (s, p) => { s.selected = null; s.items = s.items.map((i) => (i.size && p() < 0.5 ? { ...i, size: { ...i.size, w: word() } } : i)); },
  clear: (s, p) => { if (p() < 0.3) s.items.length = 0; },
  wholeLists: (s, p) => { if (p() < 0.3) [s.items, s.done] = [s.done, s.items]; },
  twice: (s, p) => { if (s.items.length) s.items.push(any(s.items, p)); },
  byIndex: (s, p) => { if (s.items.length > 1) { const a = Math.floor(p() * s.items.length), b = Math.floor(p() * s.items.length); [s.items[a], s.items[b]] = [s.items[b], s.items[a]]; } },
  grid: (s, p) => { const g = (s.days.grid ??= [[1, 2], [3]]); if (p() < 0.4) g.push([word()]); else if (g.length) { const row = any(g, p); if (Array.isArray(row)) p() < 0.5 ? row.push(word()) : row.reverse(); } },
  groups: (s, p) => { s.groups = { all: s.items.filter(() => p() < 0.5) }; },
  sameSelected: (s, p) => { if (s.items.length) s.selected = { ...any(s.items, p) }; },
  empty: (s, p) => { if (p() < 0.5) s.days["d" + Math.floor(p() * 3)] = []; else if (s.items.length) any(s.items, p).tags = []; },
  copy: (s, p) => { const one = any(s.items, p); if (s.selected === one) s.selected = null; s.items = s.items.map((i) => (i === one ? { ...i, name: word() } : i)); },
  copyAll: (s) => { s.selected = null; s.items = s.items.map((i) => ({ ...i, done: word() })); },
  refetch: (s, p) => { s.selected = null; const all = json(s.items); if (all.length) all[Math.floor(p() * all.length)].name = word(); s.items = all; },
  index: (s, p) => { const n = s.items.length; if (n) { const i = Math.floor(p() * n); if (s.selected === s.items[i]) s.selected = null; s.items[i] = { ...s.items[i], name: word() }; } },
  tag: (s, p) => { any(s.items, p)?.tags.push(word()); },
  untag: (s, p) => { any(s.items, p)?.tags.pop(); },
  tags: (s, p) => { const one = any(s.items, p); if (one) one.tags = [...one.tags, word()]; },
  column: (s, p) => { const one = any(s.items, p); if (!one) return; s.items.splice(s.items.indexOf(one), 1); s.done.push(one); },
  back: (s, p) => { const one = any(s.done, p); if (!one) return; s.done = s.done.filter((i) => i !== one); s.items.push(one); },
  select: (s, p) => { s.selected = p() < 0.2 ? null : any(s.items, p) ?? null; },
  editSelected: (s) => { if (s.selected) s.selected.name = word(); },
  theme: (s) => { s.settings.theme = word(); },
  settings: (s) => { s.settings = { ...s.settings, theme: word() }; },
  font: (s) => { s.settings = { ...s.settings, font: { ...s.settings.font, size: word() } }; },
  note: (s, p) => { s.notes["n" + Math.floor(p() * 4)] = word(); },
  noNote: (s, p) => { delete s.notes["n" + Math.floor(p() * 4)]; },
  day: (s, p) => { (s.days["d" + Math.floor(p() * 3)] ??= []).push(word()); },
  dayGone: (s, p) => { delete s.days["d" + Math.floor(p() * 3)]; },
  rollback: (s) => { const before = s.items; s.items = []; s.items = before; },
};
// Known limit: a copy of an item that is in two places at once is a new item for the log. So these do nothing then.
for (const name of ["copy", "copyAll", "refetch", "index"]) {
  const write = writes[name];
  writes[name] = (s, p) => { if (!s.items.some((i) => s.done.some((other) => other === i || other.id === i.id))) write(s, p); };
}
const any = (list, p) => list[Math.floor(p() * list.length)];
const wild = ["nestCopy", "clear", "wholeLists", "twice", "byIndex", "grid", "groups", "sameSelected"], every = Object.keys(writes), names = every.filter((name) => !wild.includes(name));
/** A copy of an item that also goes to another list in the same turn is a new item for the log. See REPORT.md. `mix` allows it. */
const simple = names.filter((name) => !["copy", "copyAll", "refetch", "index"].includes(name));

/** All that can be written on its own, by name. An item is named by its id, not by its place. */
function cells(t) {
  const all = {}, data = json(t.state);
  const fields = (i) => {
    for (const key in all) if (key.startsWith(i.id + "#")) delete all[key];
    for (const key of ["name", "done"]) all[`${i.id}.${key}`] = i[key];
    for (const tag of i.tags) all[`${i.id}#${tag}`] = true;
  };
  // Also items that are in no list at the moment: an undo can change them, and they can come back.
  for (const node of t.log.nodes.values()) if (typeof node.data.id == "string" && node.data.tags) fields(json(node.proxy));
  for (const list of ["items", "done"]) for (const i of data[list]) { all[`${list}/${i.id}`] = true; fields(i); }
  for (const key in data.notes) all[`notes.${key}`] = data.notes[key];
  for (const day in data.days) for (const w of data.days[day]) all[`day#${day}#${w}`] = true;
  all["theme"] = data.settings.theme; all["size"] = data.settings.font.size;
  return all;
}

export { writes, names, cells, start };
export function session(seed, options, { ops = 40, reload = 0.03, cut = 0.05 } = {}) {
  token = 0;
  const world = new World(seed, start, options), { r } = world, records = [], done = {}, log = [];
  const watch = (t) => { t.log.readers.add(([all]) => records.push(...all)); };
  world.tabs.forEach(watch);
  const act = (t, what, fn) => world.in(t, () => {
    t.log.flush();
    const before = cells(t), seen = { ...t.log.seen }, owner = what == "undo" || what == "redo" ? owners(t) : null;
    fn();
    t.log.flush();
    const data = json(t.state), after = cells(t), time = t.log.seen[t.log.me];
    log.push(`${world.tabs.indexOf(t)} ${what}`);
    // 1. The records of this tab say the same as its data.
    const told = model([], t.log.since()[0]);
    if (canon(told) != canon(data)) throw new Error(`the records are not the data after ${what}\n${canon(told)}\n${canon(data)}`);
    const miscount = audit(t.log);
    if (miscount) throw new Error("miscount " + miscount.replace(/^\S+/, "x") + " after " + what);
    for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) if (before[key] !== after[key]) {
      (done[key] ??= []).push({ value: after[key], me: t.log.me, time, seen, what });
      // 2. Undo and redo change only what this tab wrote last.
      if (!options.mix && owner?.has(key) && owner.get(key) !== t.log.me) throw new Error(`${what} changed ${key}, which somebody else wrote`);
    }
  });
  for (let i = 0; i < ops; i++) {
    const t = world.pick(world.tabs), dice = r();
    if (dice < reload && world.saving) { const d = t.device; world.close(t); log.push("reload"); watch(world.open(d)); }
    else if (dice < reload + cut && world.line && world.tabs.length > 1) { const u = world.pick(world.tabs.filter((x) => x != t)); if (t.lines.get(u).on) world.cut(t, u); else world.mend(t, u); }
    else if (dice < 0.2) act(t, "undo", () => t.steps.undo());
    else if (dice < 0.25) act(t, "redo", () => t.steps.redo());
    else { const count = r() < 0.2 ? 3 : 1, many = Array.from({ length: count }, () => world.pick(options.twice ? every : options.mix ? every.filter((name) => name != "twice") : count > 1 ? simple : names)); act(t, many.join("+"), () => { for (const name of many) writes[name](t.state, r); }); }
    for (let n = Math.floor(r() * 4); n--; ) world.step(false);
  }
  world.settle();
  if (process.env.LOG) console.log(log.join(" | "));
  const all = world.tabs.map((t) => canon(json(t.state)));
  // 3. All sides are the same, and the same as the simple model.
  if (new Set(all).size > 1) throw new Error("the sides differ\n" + all.join("\n"));
  const wanted = canon(model(first0(world), records));
  if (all[0] != wanted) throw new Error("not what the model says\n" + all[0] + "\n" + wanted);
  // 4. Nothing is lost: what is there is the last write, or one of several that did not know of each other.
  const end = cells(world.tabs[0]); let deleted = 0;
  const lastOf = (key) => { const list = done[key] ?? []; return list.filter((a) => !list.some((b) => b != a && b.time != a.time && (b.seen[a.me] ?? "") >= a.time)); };
  for (const key in done) {
    const last = lastOf(key);
    const [, where, id] = /^(items|done)\/(.*)/.exec(key) ?? [];
    const there = where && `${where == "items" ? "done" : "items"}/${id}`;
    if (where && !end[key] && end[there]) continue; // Somebody moved it to the other list, later.
    // It was moved, and then taken out of the other list, by somebody who did not know of the move yet, or who saw it there again.
    if (where && !end[key] && last.some((a) => a.value && lastOf(there).some((b) => !b.value && b.time != a.time && (a.seen[b.me] ?? "") < b.time))) { deleted++; continue; }
    if (key.startsWith("day#") || key.endsWith("#same")) continue; // The whole day can be deleted. The model has checked it.
    if (!options.mix && !last.some((w) => w.value === end[key])) throw new Error(`${key} is ${end[key]}, but the last writes were ${JSON.stringify(last.map((w) => [w.value, w.what]))}`);
  }
  const doubled = [...JSON.parse(all[0]).items, ...JSON.parse(all[0]).done].map((i) => i.id);
  return { deleted, doubled: doubled.length - new Set(doubled).size, log, steps: world.steps, world };
}
const first0 = (world) => lib.logOf(lib.state(start())).since()[0];
/** Who wrote each cell last, from the records of this tab. */
function owners(t) {
  const [records] = t.log.since(), times = new Map(), names = new Map(), who = new Map();
  for (const [id, key] of records) if (key && typeof key == "object" && !Array.isArray(key) && key.id) names.set(id, key.id);
  for (const [id, key, time] of records) if (typeof key == "string") {
    const by = time.slice(9);
    if (names.has(id)) who.set(`${names.get(id)}.${key}`, by);
    else if (names.has(key.replace("-", "")) && (id == ".items" || id == ".done")) who.set(`${id.slice(1)}/${names.get(key.replace("-", ""))}`, by);
    else if (id == ".settings" && key == "theme") who.set("theme", by);
    else if (id == ".settings.font") who.set("size", by);
    else if (id == ".notes") who.set("notes." + key, by);
  }
  return who;
}

export const kinds = {
  "2 people": [{ devices: 2 }], "3 people": [{ devices: 3 }], "2 people, clocks up to an hour wrong": [{ devices: 2, skew: 3.6e6 }],
  "2 tabs, only the storage": [{ devices: 1, tabs: 2, line: false }], "3 tabs, only the storage": [{ devices: 1, tabs: 3, line: false }],
  "2 tabs and another person": [{ devices: 2, tabs: 2 }], "3 people, everything in one turn": [{ devices: 3, mix: true }], "3 people, the same thing twice in one list": [{ devices: 3, mix: true, twice: true }],
  "3 people, much offline and many reloads": [{ devices: 3 }, { reload: 0.12, cut: 0.2, ops: 60 }],
  "3 tabs, long: the storage is cleaned up": [{ devices: 1, tabs: 3, line: false }, { ops: 500, part: 20 }], "2 x 2 tabs, long": [{ devices: 2, tabs: 2 }, { ops: 400, part: 20 }],
};
if (process.argv[1] == import.meta.filename) {
  const { log } = console; let failed = 0;
  for (const [name, [options, extra]] of Object.entries(kinds)) {
    const wrong = {}; let doubled = 0, deleted = 0, example; const from = performance.now();
    const count = Math.ceil(runs / (extra?.part ?? 1)); for (let seed = first; seed < first + count; seed++) try { const end = session(seed, options, extra); doubled += +!!end.doubled; deleted += +!!end.deleted; } catch (error) { const what = error.message.split("\n")[0].replace(/[wi]\d+/g, "#").slice(0, 60); wrong[what] = (wrong[what] ?? 0) + 1; example ??= `seed ${seed}: ${error.stack.slice(0, 1500)}`; failed++; }
    log(`${name.padEnd(42)} ${count} sessions, wrong: ${Object.values(wrong).reduce((a, b) => a + b, 0)}, a card in two lists: ${doubled}, moved and also deleted: ${deleted}, ${Math.round(performance.now() - from)} ms`, Object.keys(wrong).length ? wrong : "");
    if (example) log(example);
  }
  process.exit(failed ? 1 : 0);
}
