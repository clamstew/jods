// node test/cases.mjs [sessions]: what the issues of today describe, one by one
import { canon, json, lib, World } from "./world.mjs";
import { names, start, writes, cells } from "./random.mjs";
const runs = Number(process.argv[2]) || 1000, { log } = console; let failed = 0;
const check = (name, ok, more = "") => { if (!ok) failed++; log(ok ? "ok   " : "WRONG", name, more); };
const eq = (a, b) => canon(a) == canon(b);
const items = () => ({ items: [], nextId: 1 });
const add = (s, name) => { s.items.push({ id: "k" + s.nextId, name, done: false }); s.nextId++; };

{ // #461: one change of another tab, then undo here
  const w = new World(1, items, { devices: 1, tabs: 2, line: false }), [a, b] = w.tabs;
  w.in(a, () => { add(a.state, "mine"); a.log.flush(); }); w.settle();
  w.in(b, () => { add(b.state, "theirs"); b.log.flush(); }); w.settle();
  w.in(a, () => a.steps.undo()); w.settle();
  check("#461 undo leaves what the other tab added", eq(json(a.state).items.map((i) => i.name), ["theirs"]) && a.state.nextId == 3 && eq(json(a.state), json(b.state)), canon(json(a.state)));
}
{ // #303: A edits, B edits, A undoes
  const w = new World(1, start, { devices: 2 }), [a, b] = w.tabs;
  w.in(a, () => { a.state.items[0].name = "from A"; a.log.flush(); }); w.settle();
  w.in(b, () => { b.state.items[1].name = "from B"; b.log.flush(); }); w.settle();
  w.in(a, () => a.steps.undo()); w.settle();
  check("#303 undo takes back mine, not the last one", a.state.items[0].name == "A" && b.state.items[1].name == "from B" && eq(json(a.state), json(b.state)));
}
{ // #440: an object that was kept
  const w = new World(1, start, { devices: 1, tabs: 2, line: false }), [a, b] = w.tabs, card = b.state.items[1];
  w.in(a, () => { a.state.items.splice(0, 1); a.log.flush(); }); w.settle();
  w.in(b, () => { card.name = "x"; b.log.flush(); }); w.settle();
  const one = a.state.items.length == 1 && a.state.items[0].name == "x";
  w.in(b, () => { b.steps.undo(); card.name = "y"; b.log.flush(); }); w.settle();
  check("#440 a kept item is still the same, also after an undo", one && a.state.items[0].name == "y");
}
{ // #474: a move is two writes
  const w = new World(1, start, { devices: 1 }), [a] = w.tabs, before = json(a.state);
  w.in(a, () => { const [one] = a.state.items.splice(0, 1); a.state.items.splice(1, 0, one); a.steps.undo(); });
  check("#474 a move is one step", eq(json(a.state), before) && !a.steps.canUndo);
}
{ // #373: a change to something that was deleted, and the undo of that
  const w = new World(1, start, { devices: 2 }), [a, b] = w.tabs; w.cut(a, b);
  w.in(a, () => { a.state.items.splice(0, 1); a.log.flush(); });
  w.in(b, () => { b.state.items[0].name = "edited"; b.state.items.sort((x, y) => (x.id < y.id ? 1 : -1)); b.log.flush(); }); w.settle();
  const gone = a.state.items.length == 1 && b.state.items.length == 1;
  w.in(a, () => a.steps.undo()); w.settle();
  check("#373 deleted stays deleted, and the undo brings it back with the edit of the other one", gone && b.state.items.some((i) => i.name == "edited" && i.tags[0] == "x") && eq(json(a.state), json(b.state)));
}
{ // Items that were moved once, and are then put into a list that is new
  const w = new World(1, start, { devices: 2 }), [a, b] = w.tabs, d = w.devices[0];
  w.in(a, () => { a.state.done.push(...a.state.items.splice(0, 1)); a.log.flush(); a.state.groups = { all: [...a.state.done, ...a.state.items] }; a.log.flush(); }); w.settle();
  const there = b.state.groups.all.length; w.close(a); const again = w.open(d);
  check("a moved item in a new list is still there after a reload", there == 2 && again.state.groups.all.length == 2 && again.state.done.length == 1);
}
{ // An item I added and somebody else wrote into
  const w = new World(1, items, { devices: 2 }), [a, b] = w.tabs;
  w.in(a, () => { add(a.state, "new"); a.log.flush(); }); w.settle();
  w.in(b, () => { b.state.items[0].name = "new, 2 kg"; b.log.flush(); }); w.settle();
  w.in(a, () => a.steps.undo()); w.settle();
  check("undo does not remove an item somebody else wrote into", a.state.items[0]?.name == "new, 2 kg" && eq(json(a.state), json(b.state)));
}
{ // #430: storage and a slow line at the same time
  let wrong = 0;
  for (let seed = 1; seed <= runs; seed++) {
    const w = new World(seed, () => ({ n: 0 }), { devices: 1, tabs: 2 }), [a, b] = w.tabs;
    for (let i = 1; i <= 6; i++) { w.in(a, () => { a.state.n = i; a.log.flush(); }); for (let k = Math.floor(w.r() * 4); k--; ) w.step(false); }
    w.settle(); if (a.state.n != 6 || b.state.n != 6 || w.steps > 500) wrong++;
  }
  check(`#430 storage and sync together, two tabs, ${runs} orders`, !wrong, `wrong: ${wrong}`);
}
{ // #461, #501: two tabs change the same list in the same moment
  let edits = 0, lost = 0;
  for (let seed = 1; seed <= runs / 5; seed++) {
    const w = new World(seed, items, { devices: 1, tabs: 2, line: false }), wrote = [];
    w.in(w.tabs[0], () => { for (let i = 0; i < 6; i++) add(w.tabs[0].state, "n" + i); w.tabs[0].log.flush(); }); w.settle();
    // Both read the same state and write before anything of the other one has arrived.
    for (let i = 0; i < 7; i++) { w.tabs.forEach((t, n) => w.in(t, () => { const one = t.state.items[(i + n * 3) % 6]; one.name = `t${n}-${i}`; wrote.push([one.id, one.name]); t.log.flush(); })); if (w.r() < 0.5) w.step(true); }
    w.settle();
    const end = new Map(wrote); // the last write to each, and the two tabs never write to the same one at once
    for (const t of w.tabs) for (const [id, name] of end) { edits++; if (t.state.items.find((i) => i.id == id)?.name != name) lost++; }
  }
  check("#501 changes in the same moment in two tabs", !lost, `${edits} looked at, lost: ${lost} (5.0: 144 of 1,373)`);
}
{ // the 621 of 1,000: A takes everything back, B's work stays
  let right = 0, first;
  for (let seed = 1; seed <= runs; seed++) {
    const w = new World(seed, start, { devices: 2, saving: false }), [a, b] = w.tabs, own = {};
    const simple = names.filter((n) => !["copy", "copyAll", "refetch", "index", "dayGone", "day", "back", "column"].includes(n));
    for (let i = 0; i < 24; i++) {
      const t = w.pick(w.tabs), before = cells(t);
      w.in(t, () => { writes[w.pick(simple)](t.state, w.r); t.log.flush(); });
      const after = cells(t); for (const k of new Set([...Object.keys(before), ...Object.keys(after)])) if (before[k] !== after[k]) own[k] = [t, after[k]];
      while (w.step(true));
    }
    const before = cells(a); w.in(a, () => { while (a.steps.canUndo) a.steps.undo(); }); w.settle();
    const after = cells(a), base = cells({ state: start(), log: { nodes: new Map() } });
    const bad = Object.keys({ ...before, ...after, ...own }).filter((k) => {
      if (own[k]?.[0] == b) return after[k] !== own[k][1]; // B wrote it last: it stays
      return own[k]?.[0] == a && /\.(name|done)$|^(theme|size)/.test(k) && after[k] === own[k][1] && before[`items/${k.split(".")[0]}`] === undefined && after[k] !== base[k] && k in base; // A wrote it last: it is not there any more
    });
    if (!bad.length && eq(json(a.state), json(b.state))) right++; else first ??= `seed ${seed}: ${bad.map((k) => `${k} ${before[k]} -> ${after[k]}, last by ${own[k][0] == a ? "A" : "B"} ${own[k][1]}`)}`;
  }
  check("undo of everything keeps all that the other one did", right == runs, `right: ${right} of ${runs} (first try of today: 621 of 1,000) ${first ?? ""}`);
}
{ // one person alone: undo and redo go through the same states as a list of copies
  let wrong = 0, first;
  for (let seed = 1; seed <= runs; seed++) {
    const w = new World(seed, start, { devices: 1, saving: false }), [t] = w.tabs, states = [json(t.state)]; let at = 0;
    try {
      for (let i = 0; i < 40; i++) w.in(t, () => {
        const dice = w.r();
        if (dice < 0.3) { t.steps.undo(); at = Math.max(0, at - 1); }
        else if (dice < 0.45) { t.steps.redo(); at = Math.min(states.length - 1, at + 1); }
        else { const n = names.length; for (let k = w.r() < 0.3 ? 3 : 1; k--; ) writes[names[Math.floor(w.r() * n)]](t.state, w.r); t.log.flush(); const now = json(t.state); if (!eq(now, states[at]) || t.steps.canUndo && at < 0) { states.splice(at + 1, Infinity, now); at++; } else if (canon(now) != canon(states[at])) throw 0; }
        if (!eq(json(t.state), states[at])) throw new Error(`step ${i}, state ${at} of ${states.length}\n${canon(json(t.state))}\n${canon(states[at])}`);
        if (t.steps.canUndo != at > 0 || t.steps.canRedo != at < states.length - 1) throw new Error(`step ${i}: canUndo ${t.steps.canUndo}, canRedo ${t.steps.canRedo}, state ${at} of ${states.length}`);
      });
    } catch (e) { wrong++; first ??= `seed ${seed}: ${e.message}`; }
  }
  check(`undo and redo alone, next to a list of copies, ${runs} programs`, !wrong, `wrong: ${wrong} ${first ?? ""}`);
}
{ // the storage is damaged, full, or emptied
  const w = new World(1, items, { devices: 1 }); let [t] = w.tabs; const d = w.devices[0];
  const put = (name) => w.in(t, () => { add(t.state, name); t.log.flush(); }), again = () => { w.close(t); t = w.open(d); return json(t.state).items.map((i) => i.name); };
  put("one"); put("two"); const keys = Object.keys(d.storage), last = keys.at(-1), old = d.storage[last]; d.storage[last] = old.slice(0, -9);
  const after = again(); put("three"); for (let i = 0; i < 120; i++) put("x");
  check("a damaged piece: the rest is there, and the piece is still in the storage", after[0] == "one" && after.length == 1 && d.storage[last] == old.slice(0, -9), JSON.stringify(after));
  d.storage[last] = old; const healed = again();
  check("... and when it is right again, so is the list", healed.includes("two") && healed.includes("three"));
  d.full = true; put("full"); const here = t.state.items.some((i) => i.name == "full"); d.full = false; put("room");
  const names2 = again(); check("a full storage: nothing is lost here, and it is saved when there is room", here && names2.includes("full") && names2.includes("room"));
  for (const k of Object.keys(d.storage)) delete d.storage[k]; put("after"); const names3 = again();
  check("somebody empties the storage: the next change saves everything", names3.includes("one") && names3.includes("after"), `${names3.length} items`);
}
{ // #517: a page from the back/forward cache missed what the next page saved
  const w = new World(1, () => ({ name: "", address: "" }), { devices: 1 }), [one] = w.tabs, d = w.devices[0];
  w.in(one, () => { one.state.name = "x"; one.log.flush(); });
  const two = w.open(d); w.in(two, () => { two.state.address = "x"; two.log.flush(); }); one.events.length = 0; w.close(two);
  w.in(one, () => { one.state.name = "xx"; one.log.flush(); });
  const three = w.open(d); check("#517 Back: the old page does not remove what the next page saved", eq(json(three.state), { name: "xx", address: "x" }), canon(json(three.state)));
}
process.exit(failed ? 1 : 0);
