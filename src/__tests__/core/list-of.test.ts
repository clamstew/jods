// @vitest-environment jsdom
import { beforeEach, expect, test } from "vitest";
import { flush, json, listOf, onUpdate, store } from "../../index";
import { history } from "../../history";
import { persist, sync } from "../../live";

beforeEach(() => localStorage.clear());
const trip = () => store({ items: listOf({ name: "", packed: false, tags: [] as string[], due: null as number | null }) });

test("a new row is whole, and has an id", () => {
  const t = trip();
  t.items.push({ name: "Tea" }, { name: "Milk", packed: true });
  t.items.unshift({});
  t.items.splice(1, 0, { name: "Salt" });
  expect(t.items.map((x) => x.name)).toEqual(["", "Salt", "Tea", "Milk"]);
  expect(t.items.every((x) => x.id && Array.isArray(x.tags) && x.due === null)).toBe(true);
  expect(new Set(t.items.map((x) => x.id)).size).toBe(4);
  expect(Object.keys(t.items[0])[0]).toBe("id");
});

test("each row has a list of its own", () => {
  const t = trip();
  t.items.push({}, {});
  t.items[0].tags.push("red");
  expect(t.items[1].tags).toEqual([]);
  t.items.push({});
  expect(t.items[2].tags).toEqual([]);
});

test("a row that is moved stays the same object", () => {
  const t = trip();
  t.items.push({ name: "a" }, { name: "b" }, { name: "c" });
  const [a] = t.items, id = a.id;
  const [out] = t.items.splice(0, 1);
  t.items.splice(1, 0, out);
  expect(t.items.map((x) => x.name)).toEqual(["b", "a", "c"]);
  expect(t.items[1]).toBe(a);
  expect(t.items[1].id).toBe(id);
  t.items = t.items.filter((x) => x.name !== "b");
  expect(t.items[0]).toBe(a);
  t.items.sort((x, y) => (x.name < y.name ? 1 : -1));
  expect(t.items.map((x) => x.name)).toEqual(["c", "a"]);
});

test("the list stays one that knows its rows, also after filter() and undo()", () => {
  const t = trip(), h = history(t);
  t.items.push({ name: "a" });
  flush();
  t.items = t.items.filter(() => false);
  t.items.push({ name: "b" });
  expect(t.items[0].packed).toBe(false);
  flush();
  h.undo();
  t.items.push({ name: "c" });
  expect(t.items.map((x) => [x.name, x.packed])).toEqual([["a", false], ["c", false]]);
});

test("what is no list and no row does not come in", () => {
  const t = trip() as any;
  t.items = [null, 7, "x", ["y"], { name: 5, packed: "yes", id: 1 }, { name: "ok", id: 1, more: 2 }];
  expect(t.items.length).toBe(2);
  expect(t.items[0]).toMatchObject({ id: 1, name: "", packed: false });
  expect(t.items[1]).toMatchObject({ name: "ok", more: 2 });
  expect(t.items[1].id).not.toBe(1);
  for (const bad of [null, undefined, {}, "x", 7]) {
    t.items = bad;
    expect(t.items).toEqual([]);
    t.items.push({ name: "again" });
    expect(t.items[0].packed).toBe(false);
  }
});

test("rows that an older version has saved get what is new", () => {
  const old = store({ items: [{ id: "a", name: "Tea" }, { id: "b", name: "Salt" }] });
  persist(old, "trip")();
  const t = trip();
  persist(t, "trip");
  expect(t.items.map((x) => [x.id, x.name, x.packed, x.due])).toEqual([["a", "Tea", false, null], ["b", "Salt", false, null]]);
  t.items[0].packed = true;
  flush();
  const again = trip();
  persist(again, "trip");
  expect(again.items.map((x) => x.packed)).toEqual([true, false]);
});

test("saved data of another kind leaves a list", () => {
  for (const items of ["x", 7, null, { a: 1 }, [1, 2], [{ name: 3 }, null]] as any[]) {
    localStorage.clear();
    persist(store({ items }), "trip")();
    const t = trip();
    persist(t, "trip");
    expect(Array.isArray(t.items)).toBe(true);
    expect(t.items.every((x) => typeof x.name === "string" && x.packed === false && x.id)).toBe(true);
    t.items.push({ name: "new" });
    flush();
    const again = trip();
    persist(again, "trip");
    expect(again.items.at(-1)!.name).toBe("new");
  }
});

test("two versions of an app that disagree about a field do not answer each other for ever", async () => {
  const a = store({ items: listOf({ minutes: "" }) }), b = store({ items: listOf({ minutes: 0 }) });
  const { port1, port2 } = new MessageChannel();
  let sent = 0;
  const count = (p: any) => ({ postMessage: (m: any) => (sent++, p.postMessage(m)), addEventListener: (k: any, f: any) => p.addEventListener(k, f), start: () => p.start() });
  const ends = [sync(a, count(port1) as any), sync(b, count(port2) as any)];
  a.items.push({ minutes: "5" });
  await new Promise((r) => setTimeout(r, 100));
  b.items.push({ minutes: 7 });
  await new Promise((r) => setTimeout(r, 200));
  const before = sent;
  await new Promise((r) => setTimeout(r, 200));
  expect(sent).toBe(before);
  expect(sent).toBeLessThan(20);
  expect(a.items.map((x) => x.minutes)).toEqual(["5", ""]);
  expect(b.items.map((x) => x.minutes)).toEqual([0, 7]);
  ends.forEach((end) => end());
  port1.close();
});

test("first rows, and who reads hears of it", () => {
  const t = store({ items: listOf({ name: "" }, [{ name: "a" }]) });
  const seen: number[] = [];
  onUpdate(t, () => void seen.push(t.items.length));
  t.items.push({ name: "b" });
  flush();
  expect(seen).toEqual([1, 2]);
  expect(t.items[0].id).toBeTruthy();
});

test("a copy of a row gets an id of its own, and a row that replaces another one keeps it", () => {
  const t = trip();
  t.items.push({ name: "Tea" });
  const { id } = t.items[0];
  t.items.push({ ...t.items[0], name: "Copy" });
  t.items[2] = { ...t.items[0], name: "Third" };
  t.items.push({ id: "x", name: "a" } as any, { id: "x", name: "b" } as any);
  expect(new Set(t.items.map((x) => x.id)).size).toBe(5);
  t.items[0] = { ...t.items[0], packed: true };
  t.items.splice(0, 1, { ...t.items[0], name: "Green tea" });
  expect([t.items[0].id, t.items[0].name, t.items[0].packed]).toEqual([id, "Green tea", true]);
});

test("null is fine, and a date that was saved is a date again", () => {
  const make = () => store({ items: listOf({ owner: "me" as string | null, at: new Date(0) }) });
  const t = make(), stop = persist(t, "dates");
  t.items.push({ owner: null, at: new Date("2026-05-05") });
  flush();
  stop();
  const again = make();
  persist(again, "dates");
  expect([again.items[0].owner, +again.items[0].at]).toEqual([null, +new Date("2026-05-05")]);
});

test("it stays a listOf() with frozen data, with a new parent, and inside of a row", () => {
  const s = store({
    trip: { items: listOf({ name: "", packed: false }) },
    columns: listOf({ title: "", cards: listOf({ text: "", done: false }) }),
  });
  s.trip.items.push({ name: "Tea" });
  s.trip.items = json(s).trip.items;
  s.trip.items.push({ name: "Milk" });
  s.trip = { items: [{ name: "Salt" }] as any };
  s.trip.items.push({});
  expect(s.trip.items.map((x) => [!!x.id, x.name, x.packed])).toEqual([[true, "Salt", false], [true, "", false]]);
  s.columns.push({ title: "To do" }, { title: "Done", cards: [{ text: "a" }] as any });
  s.columns[0].cards.push({ text: "b" });
  expect(s.columns.map((c) => c.cards.map((x) => [!!x.id, x.text, x.done]))).toEqual([[[true, "b", false]], [[true, "a", false]]]);
  s.columns.push({});
  expect(s.columns[2].cards).toEqual([]);
});

test("rows are whole when an older version saved only one field of them", () => {
  const old = store({ items: [{ id: "a", name: "Tea", minutes: 3 as unknown }] });
  const stop = persist(old, "one-field");
  old.items[0].minutes = "5";
  flush();
  old.items[0].name = undefined as never;
  flush();
  stop();
  const now = store({ items: listOf({ name: "", minutes: 0 }) });
  persist(now, "one-field");
  expect(json(now).items).toEqual([{ id: "a", name: "", minutes: 0 }]);
});

test("rows that were saved without an id get the same one each time, and in each tab", () => {
  const old = store({ items: [{ name: "Tea" }, { name: "Tea" }, { name: "Milk" }] });
  const stop = persist(old, "no-ids");
  old.items.push({ name: "Salt" });
  flush();
  stop();
  const ids = () => {
    const s = store({ items: listOf({ name: "" }) });
    persist(s, "no-ids");
    return s.items.map((x) => x.id);
  };
  const first = ids();
  expect(new Set(first).size).toBe(4);
  expect(ids()).toEqual(first);
});
