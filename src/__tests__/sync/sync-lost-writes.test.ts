import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { store } from "../../core/store";
import { computed } from "../../computed";
import { diff } from "../../diff";
import { json } from "../../json";
import { onUpdate } from "../../life-cycle/on-update";
import { patch, sync } from "../../sync";
import type { SyncOptions } from "../../sync";
import { acts, alive, chosen, plain } from "../helpers/chosen";
import { follow } from "../helpers/follow";
import { flush } from "../../index";

const tick = (ms: number) => vi.advanceTimersByTimeAsync(ms);

/** Two sockets joined by an ordered wire that takes `delay` ms. */
function wire(delay = 0) {
  const make = (): any => ({ readyState: 1, sent: [] as any[] });
  const ends = [make(), make()];
  const on = ends.map(() => ({}) as Record<string, (e?: any) => void>);
  ends.forEach((end, i) => {
    end.addEventListener = (t: string, fn: any) => (on[i][t] = fn);
    flush();
    end.removeEventListener = () => {};
    flush();
    end.send = (data: string) => {
      if (end.readyState !== 1) throw new Error("socket is closed");
      end.sent.push(JSON.parse(data).changes);
      flush();
      setTimeout(() => {
        if (ends[1 - i].readyState === 1) on[1 - i].message({ data });
      }, delay);
    };
    flush();
    end.close = () => {
      end.readyState = 3;
      flush();
      on[i].close();
    };
    flush();
    end.open = () => {
      end.readyState = 1;
      flush();
      on[i].open();
    };
    flush();
  });
  return ends;
}

function pair<T extends object>(
  init: () => T,
  o: SyncOptions<any> = {},
  delay = 0,
) {
  const [a, b] = wire(delay);
  const A = store<any>(init() as any);
  const B = store<any>(init() as any);
  sync(a, A, { autoReconnect: false, ...o });
  sync(b, B, { autoReconnect: false, ...o });
  return { A, B, a, b };
}

describe("jods/sync keeps every write (#288)", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  // The first send is at 100 ms and arrives at 110 ms, so 101 to 109 overlap
  it.each([0, 50, 95, 101, 105, 109])(
    "keeps a write that waits while a remote patch arrives (%i ms apart)",
    async (gap) => {
      const { A, B } = pair(() => ({ x: 0, y: 0 }), {}, 10);
      B.y = 1;
      await tick(gap);
      A.x = 1;
      await tick(1000);
      expect(json(A)).toEqual({ x: 1, y: 1 });
      expect(json(B)).toEqual({ x: 1, y: 1 });
    },
  );

  it("notices a later edit inside an object the other side sent", async () => {
    const { A, B } = pair(() => ({ x: 0, u: null as any }), {}, 10);
    B.u = { n: 1 };
    await tick(105);
    A.x = 1; // waiting while { u } arrives
    await tick(15);
    A.u.n = 2;
    await tick(1000);
    expect(json(B)).toEqual({ x: 1, u: { n: 2 } });
  });

  it("does not delete a plain key that is computed on one side", async () => {
    const [a, b] = wire(10);
    const A = store<any>({ n: 1, twice: 0 });
    const B: any = store<any>({ n: 1, twice: computed((): number => B.n * 2) });
    sync(a, A);
    sync(b, B);
    A.twice = 5;
    await tick(50);
    B.n = 2;
    await tick(1000);
    expect(json(A)).toEqual({ n: 2, twice: 5 });
  });

  it("keeps a key that is computed here when the parent arrives whole", async () => {
    const [a, b] = wire(5);
    const A: any = store<any>({ note: "", cart: { qty: 1, price: 2 } });
    A.cart.total = computed(() => A.cart.qty * A.cart.price);
    const B = store<any>({ note: "", cart: null });
    sync(a, A);
    sync(b, B);
    B.cart = { qty: 3, price: 2, total: 6 };
    await tick(102);
    A.note = "hi"; // waiting while the cart arrives
    await tick(1000);
    expect(json(B)).toEqual({ note: "hi", cart: { qty: 3, price: 2, total: 6 } });
  });

  it("does not hold back an answer after a write that changed nothing", async () => {
    const { A, B, b } = pair(() => ({ n: 0, ack: 0, ui: 0, note: "" }), {}, 1);
    follow(B, (s: any) => {
      if (s.ack !== s.n) B.ack = s.n;
    });
    B.ui = 1;
    B.ui = 0;
    await tick(200);
    A.n = 5;
    await tick(200);
    B.note = "later";
    await tick(1000);
    expect(b.sent).toEqual([{ note: { __old: "", __new: "later" } }]);
  });

  it("only an item number can close a gap in a list", () => {
    const list = () => ({ l: ["a", "b", "c"] }) as any;
    for (const key of ["-1", "1.5", "x"])
      expect(patch(list(), { l: { [key]: { __removed: true } } })).toEqual(list());
  });

  it("batchUpdates sends every nested change, as one message", async () => {
    const o = { batchUpdates: true, throttle: 10 };
    const { A, B, a } = pair(() => ({ u: { name: "", email: "" } }), o);
    A.u.name = "N";
    await tick(50);
    A.u.email = "E";
    await tick(1000);
    expect(json(B)).toEqual({ u: { name: "N", email: "E" } });
    expect(a.sent).toHaveLength(1);
  });

  it("removing and adding list items at once leaves no hole", async () => {
    const { A, B } = pair(() => ({ l: [1, 2, 3] }), { throttle: 0 }, 10);
    A.l.shift();
    B.l.push(4);
    await tick(1000);
    expect(json(A)).toEqual({ l: [2, 3, 4] });
    expect(json(B)).toEqual({ l: [2, 3, 4] });
  });

  it.each([{}, { batchUpdates: true }, { throttle: 0 }])(
    "sends writes made while the socket was closed (%o)",
    async (o) => {
      const { A, B, a } = pair(() => ({ x: 0, y: 0 }), o);
      A.x = 1;
      flush();
      a.close();
      flush();
      await tick(1000);
      A.y = 1;
      flush();
      await tick(1000);
      expect(json(B)).toEqual({ x: "throttle" in o ? 1 : 0, y: 0 });
      a.open();
      flush();
      await tick(1000);
      expect(json(B)).toEqual({ x: 1, y: 1 });
    },
  );

  it("an emptied slot stays where it is", async () => {
    const { A, B } = pair(() => ({ l: ["a", "b", "c"] }), { throttle: 0 });
    A.l[1] = undefined;
    await tick(10);
    expect(json(B).l).toHaveLength(3);
    expect(B.l[2]).toBe("c");
    A.l.push("d"); // and removing the last item does not move the others
    A.l.pop();
    await tick(10);
    expect(B.l[2]).toBe("c");
  });

  it("applies all of a remote change when a subscriber throws", async () => {
    const onError = vi.fn();
    const { A, a, b } = pair(() => ({ u: { p: 0, q: 0 }, l: [1, 2], x: 0 }), { onError }, 10);
    await tick(200);
    A.x = 1; // waiting, so the patch is also applied to a copy
    const fail = vi.fn(() => {
      if (A.u.p) throw new Error("subscriber");
    });
    onUpdate(A, fail);
    const u = { p: { __new: 1 }, q: { __new: 1 } };
    const l = { 1: { __removed: 2 } };
    b.send(JSON.stringify({ clientId: "z", changes: { u, l, y: { __added: 1 } } }));
    await tick(15);
    expect(onError).toHaveBeenCalledWith(new Error("subscriber"));
    expect(json(A)).toEqual({ u: { p: 1, q: 1 }, l: [1], x: 1, y: 1 });
    await tick(1000); // and it does not go back to where it came from
    expect(a.sent).toEqual([{ x: { __old: 0, __new: 1 } }]);
  });

  it("a reply delivered inside send() does not lose track", () => {
    const socket: any = { sent: [], onmessage: null };
    const s: any = store({ x: 0, rev: 0 });
    socket.send = (m: string) => {
      socket.sent.push(JSON.parse(m).changes);
      flush();
      if (s.rev < 3)
        socket.onmessage({
          data: JSON.stringify({ clientId: "z", changes: { rev: s.rev + 1 } }),
        });
    };
    flush();
    sync(socket, s, { throttle: 0 });
    flush();
    s.x = 1;
    flush();
    s.x = 2;
    flush();
    expect(socket.sent).toEqual([
      { x: { __old: 0, __new: 1 } },
      { x: { __old: 1, __new: 2 } },
    ]);
  });

  it("stops trying after maxReconnectAttempts when send keeps throwing", async () => {
    let sends = 0;
    const socket: any = {
      onmessage: null,
      send: () => {
        sends++;
        throw new Error("closed");
      },
    };
    const s: any = store({ x: 0 });
    sync(socket, s, { throttle: 0, maxReconnectAttempts: 3, onError: () => {} });
    s.x = 1;
    await tick(120_000);
    expect(sends).toBe(4);
  });

  it("leaves out values that are computed inside list items", async () => {
    const [a, b] = wire(10);
    const A = store<any>({ l: [{ n: 1, twice: computed(() => 2) }], x: 0 });
    const B = store<any>({ l: [{ n: 1 }], x: 0 });
    sync(a, A, { autoReconnect: false });
    sync(b, B, { autoReconnect: false });
    B.l[0].twice = 9;
    await tick(105);
    A.x = 1;
    await tick(1000);
    expect(b.sent.length).toBe(1);
    expect(a.sent).toEqual([{ x: { __old: 0, __new: 1 } }]);
  });

  it("tries again when send throws, but not when the message is too large", async () => {
    const { A, B, a } = pair(() => ({ x: "", y: 0 }), {
      throttle: 0,
      maxMessageSize: 1000,
      onError: () => {},
    });
    const { send } = a;
    a.send = () => {
      throw new Error("network");
    };
    flush();
    A.x = "a";
    flush();
    a.send = send;
    flush();
    A.y = 1;
    flush();
    await tick(10);
    expect(json(B)).toEqual({ x: "a", y: 1 });
    A.x = "z".repeat(2000);
    flush();
    A.y = 2;
    flush();
    await tick(10);
    expect(json(B)).toEqual({ x: "a", y: 2 });
  });

  it("a long list stays the same on both sides", async () => {
    const rows = () =>
      Array.from({ length: 5000 }, (_, i) => ({ id: i + 1, text: `This is row number ${i + 1}, and it has some text in it`, done: false }));
    const { A, B } = pair(() => ({ rows: rows() }), { throttle: 0 });
    A.rows.shift(); // sends all rows behind it, more than 1 MB
    await tick(10);
    expect(B.rows.length).toBe(4999);
    A.rows.find((r: any) => r.id === 7).done = true;
    await tick(10);
    expect((json(B) as any).rows.filter((r: any) => r.done).map((r: any) => r.id)).toEqual([7]);
  });

  it("a change that filter blocks does not hold back later ones", async () => {
    const { A, B } = pair(() => ({ draft: "", name: "" }), {
      throttle: 0,
      filter: (p: any) => !("draft" in p),
    });
    A.draft = "x";
    flush();
    A.name = "n";
    flush();
    await tick(10);
    expect(json(B)).toEqual({ draft: "", name: "n" });
  });

  it("both sides end equal in random sessions with one writer per key", async () => {
    let seed = 5;
    const rnd = (n: number) =>
      ((seed = (seed * 16807) % 2147483647) >> 8) % n;
    const init = () => ({
      a: { p: 0, q: { r: 0 } },
      b: { p: 0, q: { r: 0 } },
      la: [0],
      lb: [0],
    });
    for (let run = 0; run < 300; run++) {
      const { A, B, a, b } = pair(
        init,
        {
          batchUpdates: !rnd(3),
          throttle: [0, 20, 100][rnd(3)],
          batchTimeWindow: 60,
        },
        rnd(40),
      );
      let down = false;
      for (let i = 1; i < 14; i++) {
        const [s, k] = rnd(2) ? [A, "a"] : [B, "b"];
        const list = s["l" + k];
        [
          () => (s[k].p = i),
          () => (s[k].q.r = i),
          () => (s[k] = { p: i, q: { r: i } }),
          () => (s[k]["n" + rnd(3)] = i),
          () => delete s[k]["n" + rnd(3)],
          () => list.push(i),
          () => list.shift(),
          () => list.splice(rnd(3), rnd(2), i),
          // A list that becomes an object, and back (#449)
          () => (s[k].v = [[], [i, { p: i }], {}, { p: i, 0: [i] }][rnd(4)]),
          () => (s[k].q.r = [[], [{ p: i }], {}, { 0: i }][rnd(4)]),
        ][rnd(10)]();
        await tick(rnd(70));
        if (!down && !rnd(8)) {
          await tick(300); // nothing on the wire: jods does not resend that
          down = true;
          a.close();
          b.close();
        } else if (down && rnd(2)) {
          down = false;
          a.open();
          b.open();
        }
      }
      if (down) {
        a.open();
        b.open();
      }
      await tick(2000);
      expect(json(A), `run ${run}`).toEqual(json(B));
    }
  });
});

// `A.current = A.tasks[0]` puts one object at two places. What the other side chose was written into it
describe("jods/sync and an object at two places", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());
  const board = (one: any = 1, two: any = 2, more?: () => object) => ({
    tasks: [{ id: one, text: "one", tags: ["x"], ...more?.() }, { id: two, text: "two", tags: ["x"], ...more?.() }],
    current: null as any,
  });
  const texts = (s: any) => [s.tasks.map((task: any) => task.text), s.current?.text];

  it.each([
    ["ids 1 and 2", board],
    ["ids 0 and 1", () => board(0, 1)],
    ["ids 1 and 0", () => board(1, 0)],
    ["with a computed value", () => board(1, 2, () => ({ size: computed(() => 1) }))],
  ])("the other side chooses another item: the list keeps its items (%s)", async (_, start) => {
    const { A, B } = pair(start);
    A.current = A.tasks[0];
    await tick(200);
    B.current = B.tasks[1];
    await tick(200);
    expect(texts(A)).toEqual([["one", "two"], "two"]);
    expect(texts(B)).toEqual([["one", "two"], "two"]);
    expect(A.current).toBe(A.tasks[1]); // as on the other side: the chosen one is the one in the list
    A.current.tags.push("y"); // and nothing inside is shared with the first task
    await tick(200);
    expect(json(B)).toEqual(json(A));
    expect(A.tasks.map((task: any) => task.tags.length)).toEqual([1, 2]);
  });

  it.each([
    ["deletes the chosen item", (s: any) => s.tasks.shift(), [["two"], "one"]],
    ["sorts the list", (s: any) => s.tasks.reverse(), [["two", "one"], "one"]],
    ["adds one in front", (s: any) => s.tasks.unshift({ id: 3, text: "three", tags: [] }), [["three", "one", "two"], "one"]],
    ["deletes it and chooses no one", (s: any) => (s.tasks.shift(), (s.current = null)), [["two"], undefined]],
  ])("the other side %s: list and choice are right", async (_, change, want) => {
    const { A, B } = pair(board);
    A.current = A.tasks[0];
    await tick(200);
    change(B);
    await tick(200);
    expect([texts(A), texts(B)]).toEqual([want, want]);
  });

  it.each(acts)("the other side %s: each task keeps its method, getter and computed value", async (_, act, ids, id) => {
    const [a, b] = wire();
    const A = chosen();
    const B = chosen();
    sync(a, A, { autoReconnect: false });
    sync(b, B, { autoReconnect: false });
    act(B);
    await tick(200);
    expect(plain(A)).toEqual([...ids, id].map((id) => [id, 0]));
    expect(A.tasks.indexOf(A.current)).toBe(ids.indexOf(id)); // the chosen one is the one in the list
    expect(alive(A)).not.toContain(false);
    await tick(200);
    expect(plain(B)).toEqual(plain(A));
    B.tasks[0].n = 5; // and what the other side changes after that is the same on both
    await tick(200);
    expect(plain(A)).toEqual(plain(B));
  });

  it("random changes in turns: both sides stay the same", () => {
    let seed = 1;
    const data = (s: any) => json({ tasks: s.tasks.map(({ id, n }: any) => ({ id, n })), current: { id: s.current.id, n: s.current.n } });
    const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    const acts: ((s: any, i: number) => unknown)[] = [
      (s, i) => (s.current = s.tasks[i]),
      (s, i) => s.tasks[i].n++,
      (s) => s.current.n++,
      (s) => s.tasks.reverse(),
      (s, i) => s.tasks.unshift(...s.tasks.splice(i, 1)),
      (s, i) => s.tasks.length > 2 && s.tasks.splice(i, 1),
      (s) => s.tasks.push({ id: 10 + seed, n: 0 }),
      (s, i) => (s.tasks = s.tasks.filter((_: any, at: number) => at !== i || at === 0)),
    ];
    for (let program = 0; program < 300; program++) {
      const sides = [chosen(), chosen()];
      for (let turn = 0; turn < 8; turn++) {
        const [one, two] = turn % 2 ? sides : [sides[1], sides[0]];
        const before = data(one);
        for (let n = 1 + random(3); n--; ) acts[random(acts.length)](one, random(one.tasks.length));
        patch(two, JSON.parse(JSON.stringify(diff(before, data(one)) ?? {})));
        expect([program, turn, ...plain(two)]).toEqual([program, turn, ...plain(one)]);
        // A new task, or one that is chosen while the one from before is not in the list, comes as an object of its own (#440)
        const i = one.tasks.indexOf(one.current);
        if (i >= 0) two.current = two.tasks[i];
      }
    }
  });

  // Both texts are the same before, so the change of `current` does not name its text
  it("the other side changes the item from before in the same turn: the chosen one does not get that", async () => {
    const { A, B } = pair(() => ({ tasks: [{ id: 1, text: "one" }, { id: 2, text: "one" }], current: null as any }));
    A.current = A.tasks[0];
    await tick(200);
    B.tasks[0].text = "edited";
    B.current = B.tasks[1];
    await tick(200);
    expect(texts(A)).toEqual([["edited", "one"], "one"]);
    B.tasks[0].text = "again";
    B.current = { id: 3, text: "one" }; // one that is not in the list
    await tick(200);
    expect(texts(A)).toEqual([["again", "one"], "one"]);
  });

  it("the chosen item gets its real id at both places: it stays one object", async () => {
    const { A, B } = pair(() => board("new"));
    const task = (A.current = A.tasks[0]);
    await tick(200);
    B.tasks[0].id = B.current.id = 17;
    await tick(200);
    expect(A.current).toBe(A.tasks[0]);
    expect(task).toBe(A.current);
    task.text = "ONE"; // a form that was open already
    await tick(200);
    expect(texts(B)).toEqual([["ONE", "two"], "ONE"]);
  });

  it.each([
    ["with markers from diff()", { current: { id: { __old: 1, __new: 2 }, text: { __old: "one", __new: "two" } } }],
    ["as plain values from a server", { current: { id: 2, text: "two" } }],
  ])("patch() %s", (_, change) => {
    const s = store<any>(board());
    s.current = s.tasks[0];
    patch(s, change as any);
    expect(json(s)).toEqual({ ...board(), current: { id: 2, text: "two", tags: ["x"] } });
    expect(s.current).toBe(s.tasks[1]);
  });

  it("patch() with one that is not in the list, or not the same there: a new object", () => {
    const s = store<any>({ ...board(), n: 0 });
    s.current = s.tasks[0];
    patch(s, { current: { id: 3, text: "three" } });
    expect(texts(s)).toEqual([["one", "two"], "three"]);
    s.current = s.tasks[0];
    patch(s, { current: { id: 2, text: "a draft of two" } });
    expect(texts(s)).toEqual([["one", "two"], "a draft of two"]);
    patch(s, { current: { text: "another" } });
    expect(texts(s)).toEqual([["one", "two"], "another"]);
  });

  it("a new one without an id is not linked to something that only looks the same", () => {
    const s = store<any>({ ...board(), draft: { text: "" } });
    s.current = s.tasks[0];
    patch(s, { current: { id: { __old: 1 }, text: { __old: "one", __new: "" }, tags: { __removed: ["x"] } } } as any);
    expect(json(s)).toEqual({ ...board(), current: { text: "" }, draft: { text: "" } });
    s.current.text = "typed";
    expect(s.draft.text).toBe("");
  });

  it("items of a class: the chosen one is the instance in the list", async () => {
    class Task {
      constructor(public id: number, public text: string) {}
      size() {
        return this.text.length;
      }
    }
    const { A, B } = pair(() => ({ tasks: [new Task(1, "one"), new Task(2, "second")], current: null as any }));
    A.current = A.tasks[0];
    await tick(200);
    B.current = B.tasks[1];
    await tick(200);
    expect(A.tasks.map((task: Task) => task.text)).toEqual(["one", "second"]);
    expect(A.current.size()).toBe(6);
  });

  it("items with a getter and a method: the chosen one has both", async () => {
    const item = (id: number) => ({ id, n: id, get double() { return this.n * 2; }, up() { this.n++; } }); // prettier-ignore
    const { A, B } = pair(() => ({ tasks: [item(1), item(2)], current: null as any }));
    A.current = A.tasks[0];
    await tick(200);
    B.current = B.tasks[1];
    await tick(200);
    A.current.up();
    expect(A.tasks.map((task: any) => [task.n, task.double])).toEqual([[1, 2], [3, 6]]);
  });

  it("items that are stores stay stores", () => {
    const s = store<any>({ tasks: board().tasks.map((task) => store(task)), current: null });
    s.current = s.tasks[0];
    patch(s, { current: { id: 2, text: "two" } });
    expect(s.current).toBe(s.tasks[1]);
    expect(s.current.subscribe).toBeTypeOf("function");
    expect(texts(s)).toEqual([["one", "two"], "two"]);
  });

  it("runs no getter of something else, as before", () => {
    let runs = 0;
    const s = store<any>({
      user: { id: 1, name: "Pip" },
      other: {
        get broken() {
          runs++;
          throw new Error("no");
        },
      },
    });
    patch(s, { user: { id: 2, name: "Dewey" } });
    expect([s.user.name, runs]).toEqual(["Dewey", 0]);
  });

  it("the same id: it stays one object at both places", () => {
    const s = store<any>(board());
    s.current = s.tasks[0];
    patch(s, { current: { id: 1, text: "ONE" } });
    expect(s.current).toBe(s.tasks[0]);
    expect(texts(s)).toEqual([["ONE", "two"], "ONE"]);
  });

  it("an object at one place stays that object, with its getters, also with another id", () => {
    const s = store<any>({
      user: {
        id: 1,
        name: "Pip",
        get letter() {
          return this.name[0];
        },
      },
    });
    const { user } = s;
    patch(s, { user: { id: 2, name: "Dewey" } });
    expect(s.user).toBe(user);
    expect(user.letter).toBe("D");
  });

  it("a subscriber that calls patch() does not run again because of the id that it writes", () => {
    const s = store({ chosen: 1, view: { id: 1 } });
    let runs = 0;
    onUpdate(s, () => {
      runs++;
      patch(s, { view: { id: s.chosen } });
    });
    s.chosen = 2;
    flush();
    expect([s.view.id, runs]).toEqual([2, 2]);
  });

  it("an object that has itself inside", () => {
    const node: any = { id: 1, text: "one" };
    node.next = node;
    const s = store<any>({ node, n: 0 });
    patch(s, { node: { id: 2, text: "two" }, n: 1 });
    expect([s.node.text, s.node.next === s.node, s.n]).toEqual(["two", true, 1]);
    s.other = s.node; // at two places it can not be copied. So it is as before: both get the new one
    patch(s, { other: { id: 3, text: "three" } });
    expect(s.node.text).toBe("three");
  });
});
