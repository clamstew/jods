// Two pages (A, B) and a server. Each case: both write before they hear of each other, then everything is delivered.
// All sides always end the same. The question is whether what they end with is what the people meant.
import { store, sync, onUpdate } from "./jods.mjs";
import { as, act, settle, wire, pass } from "./net.mjs";
const trio = async (first) => {
  const mk = (name) => ({ name, store: store(JSON.parse(JSON.stringify(first))) }), S = mk("S"), A = mk("A"), B = mk("B");
  const wa = wire(A, S), wb = wire(B, S), wires = [wa, wb];
  sync(wa.ends[1], S.store, { source: true }); sync(wb.ends[1], S.store); sync(wa.ends[0], A.store); sync(wb.ends[0], B.store);
  await settle(wires);
  return { S, A, B, wires, a: A.store, b: B.store, end: async (label) => { await settle(wires); const out = [S, A, B].map((x) => JSON.stringify(x.store)); console.log(label + "\n   " + (out[0] === out[1] && out[1] === out[2] ? "all: " + out[0] : out.join("\n   ")) + "\n"); } };
};
const T = (id, title) => ({ id, title, done: false });

{ const t = await trio({ todo: [T(7, "Buy milk")], done: [] });
  await act(t.A, () => t.a.done.push(...t.a.todo.splice(0, 1)));          // A drags the card to "done"
  pass(5); await act(t.B, () => (t.b.todo[0].title = "Buy milk and eggs")); // B, a moment later, has typed more
  await t.end("1. A moves a card to another list, B edits it: B's text is gone"); }

{ const t = await trio({ tasks: [T(7, "Buy milk")] });
  await act(t.B, () => (t.b.tasks[0].title = "Buy milk and eggs")); await settle(t.wires); // everybody has B's text
  let gone; await act(t.A, () => (gone = JSON.parse(JSON.stringify(t.a.tasks.splice(0, 1)[0])))); // A removes the row. No settle: B has not heard
  pass(5); await act(t.B, () => (t.b.tasks[0].done = true));              // B ticks it at the same time
  await settle(t.wires); pass(5);
  await act(t.A, () => t.a.tasks.push(gone));                              // A: undo, the row comes back as A had it
  await t.end("2. A removes a row, B ticks it, A takes the removal back: B's tick is gone (done should be true)"); }

{ const t = await trio({ tags: ["a"] });
  await act(t.A, () => t.a.tags.push("from A")); pass(5); await act(t.B, () => t.b.tags.push("from B"));
  await t.end("3. A list without ids, both add one: one of the two is gone"); }

{ const t = await trio({ tasks: [T(1, "one")] });
  await act(t.A, () => t.a.tasks.push(T(t.a.tasks.length + 1, "A's new task"))); pass(5);
  await act(t.B, () => t.b.tasks.push(T(t.b.tasks.length + 1, "B's new task")));
  await t.end("4. Both add a row with id = length + 1 (what agents write): one task is gone"); }

{ const t = await trio({ count: 5 });
  await act(t.A, () => t.a.count++); pass(5); await act(t.B, () => t.b.count++);
  await t.end("5. counter.count++ on both: 6, not 7"); }

{ const t = await trio({ n: 0, updatedAt: 0 });
  let runs = 0; for (const x of [t.A, t.B]) onUpdate(x.store, () => { runs++; x.store.updatedAt = Date.now(); });
  await act(t.A, () => t.a.n++);
  let messages = 0; for (let i = 0; i < 200; i++) { pass(100); const before = t.wires[0].log.length + t.wires[1].log.length; await settle(t.wires); messages += t.wires[0].log.length + t.wires[1].log.length - before; }
  console.log(`6. Both stamp updatedAt in a subscriber: after one n++ and 20 seconds of quiet, ${messages} more messages, ${runs} runs. It never ends.\n`); }
