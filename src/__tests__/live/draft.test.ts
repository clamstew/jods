/** `draft()` of jods/live: a copy whose changes wait for a yes. These cases try to break it. */
import { describe, expect, it } from "vitest";
import { computed, flush, json, onUpdate, store } from "../../index";
import { history } from "../../history";
import { draft, persist, sync } from "../../live";
import { serve } from "../../live/server";

/** A socket and its other end. */
const pair = () => {
  const end = (): any => ({ fns: [] as any[], readyState: 1, other: null as any, addEventListener(t: string, f: any) { if (t === "message") this.fns.push(f); }, removeEventListener() {}, send(data: string) { const to = this.other; setTimeout(() => to.fns.forEach((f: any) => f({ data }))); }, close() {} });
  const a = end(), b = end();
  a.other = b;
  b.other = a;
  return [a, b];
};
const wait = (ms = 20) => new Promise((r) => setTimeout(r, ms));

const make = () =>
  store({
    title: "Board",
    tasks: [
      { id: "a", text: "Shop", done: false },
      { id: "b", text: "Cook", done: false },
      { id: "c", text: "Eat", done: false },
    ],
  });
const texts = (s: any) => s.tasks.map((t: any) => t.text).join(",");
const say = (plan: any) => plan.changes.map((c: any) => `${c.kind} ${c.path.join(".")}`).sort();

describe("draft", () => {
  it("is the same data, and its changes stay in it", () => {
    const board = make(), plan = draft(board);
    flush();
    expect(json(plan.store)).toEqual(json(board));
    plan.store.tasks[0].text = "Shop for Friday";
    plan.store.tasks.push({ id: "d", text: "Sleep", done: false });
    flush();
    expect(texts(board)).toBe("Shop,Cook,Eat");
    expect(say(plan)).toEqual(["add tasks.d", "set tasks.a.text"]);
    const c = plan.changes.find((c) => c.kind === "set")!;
    expect([c.was, c.is]).toEqual(["Shop", "Shop for Friday"]);
  });
  it("accept() puts all into the store, and nothing waits any more", () => {
    const board = make(), plan = draft(board);
    plan.store.tasks[0].text = "Shop for Friday";
    plan.store.tasks.push({ id: "d", text: "Sleep", done: false });
    plan.store.tasks.splice(1, 1);
    plan.store.title = "Friday";
    flush();
    expect(plan.changes.length).toBe(4);
    plan.accept();
    flush();
    expect(json(board)).toEqual(json(plan.store));
    expect(texts(board)).toBe("Shop for Friday,Eat,Sleep");
    expect(board.title).toBe("Friday");
    expect(plan.changes).toEqual([]);
  });
  it("accepts and rejects one by one", () => {
    const board = make(), plan = draft(board);
    plan.store.tasks[0].text = "A";
    plan.store.tasks[1].done = true;
    plan.store.tasks.splice(2, 1);
    plan.store.tasks.unshift({ id: "z", text: "First", done: false });
    flush();
    const of = (kind: string, path: string) => plan.changes.find((c) => c.kind === kind && c.path.join(".") === path)!;
    plan.reject(of("set", "tasks.a.text"));
    expect(plan.store.tasks[1].text).toBe("Shop");
    plan.accept(of("set", "tasks.b.done"));
    expect(board.tasks[1].done).toBe(true);
    plan.reject(of("remove", "tasks.c"));
    expect(texts(plan.store)).toBe("First,Shop,Cook,Eat");
    plan.accept(of("add", "tasks.z"));
    flush();
    expect(texts(board)).toBe("First,Shop,Cook,Eat");
    expect(plan.changes).toEqual([]);
    expect(json(board)).toEqual(json(plan.store));
  });
  it("follows the store while it waits, and a later change of the store to the same field wins", () => {
    const board = make(), plan = draft(board);
    plan.store.tasks[0].text = "from the draft";
    flush();
    board.tasks[1].text = "Bake";
    board.tasks.push({ id: "e", text: "New", done: false });
    flush();
    expect(texts(plan.store)).toBe("from the draft,Bake,Eat,New");
    expect(say(plan)).toEqual(["set tasks.a.text"]);
    board.tasks[0].text = "from the board";
    flush();
    expect(plan.store.tasks[0].text).toBe("from the board");
    expect(plan.changes).toEqual([]);
  });
  it("a new row with later changes in it is one change, and reject takes all of it away", () => {
    const board = make(), plan = draft(board);
    plan.store.tasks.push({ id: "d", text: "Sleep", done: false });
    flush();
    plan.store.tasks[3].done = true;
    plan.store.tasks[3].text = "Sleep long";
    flush();
    expect(say(plan)).toEqual(["add tasks.d"]);
    expect(plan.changes[0].is).toEqual({ id: "d", text: "Sleep long", done: true });
    plan.reject(plan.changes[0]);
    flush();
    expect(texts(plan.store)).toBe("Shop,Cook,Eat");
    expect(plan.changes).toEqual([]);
    plan.accept();
    flush();
    expect(texts(board)).toBe("Shop,Cook,Eat");
  });
  it("a change in a row that the store deleted meanwhile is no change any more", () => {
    const board = make(), plan = draft(board);
    plan.store.tasks[1].text = "Cook well";
    flush();
    board.tasks.splice(1, 1);
    flush();
    expect(texts(plan.store)).toBe("Shop,Eat");
    expect(plan.changes).toEqual([]);
    plan.accept();
    flush();
    expect(texts(board)).toBe("Shop,Eat");
  });
  it("the draft deletes a row that somebody changes meanwhile: was shows the new text, accept deletes, reject shows it", () => {
    const board = make(), plan = draft(board), other = draft(board);
    plan.store.tasks.splice(1, 1);
    other.store.tasks.splice(1, 1);
    flush();
    board.tasks[1].text = "Cook now";
    flush();
    expect(plan.changes[0].was.text).toBe("Cook now");
    plan.accept();
    flush();
    expect(texts(board)).toBe("Shop,Eat");
    board.tasks.push({ id: "q", text: "Q", done: false });
    flush();
    expect(texts(other.store)).toBe("Shop,Eat,Q");
    expect(other.changes).toEqual([]); // both wanted the same
  });
  it("moves: reject puts the row back, accept moves it in the store", () => {
    const board = make(), plan = draft(board);
    plan.store.tasks.unshift(plan.store.tasks.pop()!);
    flush();
    expect(texts(plan.store)).toBe("Eat,Shop,Cook");
    expect(say(plan)).toEqual(["move tasks.c"]);
    plan.reject();
    expect(texts(plan.store)).toBe("Shop,Cook,Eat");
    plan.store.tasks.reverse();
    flush();
    plan.accept();
    flush();
    expect(texts(board)).toBe("Eat,Cook,Shop");
    expect(plan.changes).toEqual([]);
  });
  it("accept is one undo step of the store, and the draft follows the undo", () => {
    const board = make(), mine = history(board), plan = draft(board);
    board.title = "Mine";
    flush();
    plan.store.tasks[0].text = "A";
    plan.store.tasks.push({ id: "d", text: "D", done: false });
    plan.store.tasks.splice(1, 1);
    flush();
    plan.accept();
    flush();
    expect(texts(board)).toBe("A,Eat,D");
    mine.undo();
    flush();
    expect(texts(board)).toBe("Shop,Cook,Eat");
    expect(board.title).toBe("Mine");
    expect(texts(plan.store)).toBe("Shop,Cook,Eat");
    mine.redo();
    flush();
    expect(texts(board)).toBe("A,Eat,D");
  });
  it("undo inside the draft takes a proposal back", () => {
    const board = make(), plan = draft(board), steps = history(plan.store);
    plan.store.tasks[0].text = "A";
    flush();
    expect(plan.changes.length).toBe(1);
    steps.undo();
    flush();
    expect(plan.store.tasks[0].text).toBe("Shop");
    plan.accept();
    flush();
    expect(board.tasks[0].text).toBe("Shop");
  });
  it("changes can be followed, and a copy can have computed keys", () => {
    const board = make();
    const copy: any = store({ left: computed(() => copy.tasks?.filter((t: any) => !t.done).length) });
    const plan = draft(board, copy);
    let seen = 0, runs = 0;
    onUpdate(plan.store, () => void (runs++, (seen = plan.changes.length)));
    flush();
    expect(plan.store.left).toBe(3);
    expect(plan.changes).toEqual([]);
    plan.store.tasks[0].done = true;
    flush();
    expect(seen).toBe(1);
    expect(plan.store.left).toBe(2);
    expect((board as any).left).toBe(undefined);
    plan.reject();
    flush();
    expect(seen).toBe(0);
    expect(plan.store.left).toBe(3);
  });
  it("what is accepted goes to the other people, what waits does not", () => {
    const { port1, port2 } = new MessageChannel();
    const board = make(), far = store({}) as any;
    const a = sync(board, port1 as any), b = sync(far, port2 as any);
    const plan = draft(board);
    plan.store.tasks[0].text = "A";
    plan.store.tasks[1].text = "B";
    flush();
    plan.accept(plan.changes.find((c) => c.path[1] === "a"));
    flush();
    return new Promise<void>((done) => setTimeout(() => {
      expect(texts(far)).toBe("A,Cook,Eat");
      far.tasks[2].text = "from far";
      flush();
      setTimeout(() => {
        expect(texts(plan.store)).toBe("A,B,from far");
        expect(plan.changes.length).toBe(1);
        a(), b(), port1.close(), port2.close();
        done();
      }, 30);
    }, 30));
  });
  it("a write and accept() in the same turn, with no flush", () => {
    const board = make(), plan = draft(board);
    board.title = "B";
    plan.store.tasks[0].text = "A";
    plan.accept();
    expect(board.tasks[0].text).toBe("A");
    expect(plan.store.title).toBe("B");
    expect(plan.changes).toEqual([]);
  });
  it("two drafts change the same field: the one that is accepted last stays, and the other draft shows it", () => {
    const board = make(), one = draft(board), two = draft(board);
    one.store.tasks[0].text = "one";
    flush();
    two.store.tasks[0].text = "two";
    flush();
    two.accept();
    flush();
    expect(one.store.tasks[0].text).toBe("two"); // it was written later
    expect(one.changes).toEqual([]);
    one.store.tasks[0].text = "one again";
    one.accept();
    flush();
    expect([board.tasks[0].text, two.store.tasks[0].text]).toEqual(["one again", "one again"]);
  });
  it("lists without ids, objects inside, keys that come and go", () => {
    const board: any = store({ sizes: [1, 2, 3], look: { color: "red", font: { size: 12 } }, tags: ["a", "b"] });
    const plan = draft(board);
    plan.store.sizes.push(4);
    plan.store.look.font.size = 14;
    delete plan.store.look.color;
    plan.store.look.dark = true;
    plan.store.tags.push("c");
    flush();
    expect(say(plan)).toEqual(["add look.dark", "add tags.c", "remove look.color", "set look.font.size", "set sizes"]);
    plan.reject(plan.changes.find((c) => c.path.join() === "look,color"));
    plan.reject(plan.changes.find((c) => c.path.join() === "sizes"));
    expect(plan.store.look.color).toBe("red");
    expect(plan.store.sizes).toEqual([1, 2, 3]);
    plan.accept();
    flush();
    expect(json(board)).toEqual({ sizes: [1, 2, 3], look: { color: "red", font: { size: 14 }, dark: true }, tags: ["a", "b", "c"] });
    expect(plan.changes).toEqual([]);
  });
  it("a draft of a row replaced as a whole, and a draft that the store overwrites as a whole", () => {
    const board = make(), plan = draft(board);
    plan.store.tasks[0] = { id: "a", text: "New a", done: true };
    plan.store.tasks[1].text = "B";
    flush();
    (board as any).tasks = [{ id: "b", text: "Only", done: false }];
    flush();
    expect(texts(plan.store)).toBe("Only");
    expect(plan.changes).toEqual([]);
    plan.accept();
    expect(texts(board)).toBe("Only");
  });
  it("with a server that refuses: the accepted change goes back in the store and in the draft", async () => {
    const host = make(), page = store({}) as any, [a, b] = pair();
    serve(host, b, { canWrite: (path) => path[2] !== "text" && path.length > 2 });
    const live = sync(page, () => a);
    await wait();
    const plan = draft(page);
    expect(texts(plan.store)).toBe("Shop,Cook,Eat");
    plan.store.tasks[0].text = "No";
    plan.store.tasks[1].done = true;
    flush();
    plan.accept();
    expect(page.tasks[0].text).toBe("No");
    await wait();
    expect([host.tasks[0].text, host.tasks[1].done]).toEqual(["Shop", true]);
    expect([page.tasks[0].text, page.tasks[1].done]).toEqual(["Shop", true]);
    expect([plan.store.tasks[0].text, plan.store.tasks[1].done]).toEqual(["Shop", true]);
    expect(plan.changes).toEqual([]);
    host.tasks.push({ id: "h", text: "Host", done: false });
    await wait();
    expect(texts(plan.store)).toBe("Shop,Cook,Eat,Host");
    live();
  });
  it("a draft that is made before the page has heard of the server follows the new start", async () => {
    const host = make(), page = store({ tasks: [] }) as any, [a, b] = pair();
    const plan = draft(page);
    plan.store.tasks.push({ id: "p", text: "Proposed", done: false });
    flush();
    serve(host, b);
    const live = sync(page, () => a);
    await wait();
    expect(texts(page)).toBe("Shop,Cook,Eat");
    expect(texts(plan.store)).toContain("Proposed");
    expect(say(plan)).toEqual(["add tasks.p"]);
    plan.accept();
    await wait();
    expect(texts(host)).toContain("Proposed");
    expect(json(plan.store)).toEqual(json(page));
    live();
  });
  it("end(): the draft does not follow any more, and the store does not keep it", () => {
    const board = make(), plan = draft(board);
    plan.end();
    board.title = "Later";
    flush();
    expect(plan.store.title).toBe("Board");
  });
  it("recipe: the agent drafts on the server, a person answers on a page. The proposals are rows of the shared store", async () => {
    const host: any = store({ tasks: json(make()).tasks, proposals: [] }), page = store({}) as any, [a, b] = pair();
    serve(host, b, { canWrite: (path) => path[0] === "tasks" || (path[0] === "proposals" && path[2] === "answer") });
    const live = sync(page, () => a);
    // the server
    const plan = draft(host);
    const publish = () => void (host.proposals = plan.changes.map((c) => ({ id: c.path.join("/"), kind: c.kind, was: c.was && JSON.parse(JSON.stringify(c.was)), is: c.is && JSON.parse(JSON.stringify(c.is)) })));
    onUpdate(host, () => {
      const answered = host.proposals.filter((p: any) => p.answer !== undefined);
      for (const p of answered) {
        const change = plan.changes.find((c) => c.path.join("/") === p.id);
        if (change) p.answer ? plan.accept(change) : plan.reject(change);
      }
      if (answered.length) publish();
    });
    // the agent
    plan.store.tasks[0].text = "Shop for Friday";
    plan.store.tasks.splice(2, 1);
    plan.store.tasks.push({ id: "n", text: "Invite Ann", done: false });
    publish();
    await wait();
    // the page
    expect(page.proposals.map((p: any) => p.kind + " " + p.id).sort()).toEqual(["add tasks/n", "remove tasks/c", "set tasks/a/text"]);
    expect(texts(page)).toBe("Shop,Cook,Eat");
    page.proposals.find((p: any) => p.kind === "set").answer = true;
    page.proposals.find((p: any) => p.kind === "remove").answer = false;
    page.tasks[1].done = true;
    await wait(40);
    expect(texts(page)).toBe("Shop for Friday,Cook,Eat");
    expect(page.tasks[1].done).toBe(true);
    expect(page.proposals.map((p: any) => p.id)).toEqual(["tasks/n"]);
    page.proposals[0].answer = true;
    await wait(40);
    expect(texts(host)).toBe("Shop for Friday,Cook,Eat,Invite Ann");
    expect(json(page)).toEqual(json(host));
    expect(host.proposals).toEqual([]);
    live();
  });
  it("a draft of a draft: accept goes one level up each time", () => {
    const board = make(), one = draft(board), two = draft(one.store);
    two.store.tasks[0].text = "deep";
    flush();
    two.accept();
    flush();
    expect([one.store.tasks[0].text, one.changes.length, board.tasks[0].text]).toEqual(["deep", 1, "Shop"]);
    one.accept();
    flush();
    expect(board.tasks[0].text).toBe("deep");
  });
  it("a draft that is saved with persist() is there after a reload, and still waits", () => {
    localStorage.clear();
    const board = make();
    persist(board, "board");
    const plan = draft(board), end = persist(plan.store, "plan");
    plan.store.tasks[0].text = "proposed";
    plan.store.tasks.push({ id: "p", text: "new", done: false });
    flush();
    end();
    plan.end();
    const again = make();
    persist(again, "board");
    const plan2 = draft(again);
    persist(plan2.store, "plan");
    flush();
    expect(texts(again)).toBe("Shop,Cook,Eat");
    expect(say(plan2)).toEqual(["add tasks.p", "set tasks.a.text"]);
    plan2.accept();
    flush();
    expect(texts(again)).toBe("proposed,Cook,Eat,new");
    expect(plan2.changes).toEqual([]);
  });
  it("random: after accept or reject of everything, draft and store are the same, and the store is what the choice says", () => {
    let seed = +(process.env.SEED || 7);
    const rnd = (n: number) => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff), seed % n);
    let next = 0;
    const act = (s: any) => {
      const t = s.tasks, i = rnd(t.length || 1), k = rnd(6);
      if (k === 0 || !t.length) t.splice(rnd(t.length + 1), 0, { id: "n" + next++, text: "t" + next, done: false });
      else if (k === 1) t.splice(i, 1);
      else if (k === 2) t[i].text = "x" + next++;
      else if (k === 3) t[i].done = !t[i].done;
      else if (k === 4) t.splice(rnd(t.length), 0, t.splice(i, 1)[0]);
      else s.title = "T" + next++;
    };
    for (let run = 0; run < +(process.env.RUNS || 300); run++) {
      const board = make(), mine = history(board), plan = draft(board), two = draft(board);
      for (let i = rnd(10); i--; ) {
        const k = rnd(8);
        if (k === 7) mine.undo();
        else act(k > 4 ? two.store : k > 1 ? plan.store : board);
        if (rnd(2)) flush();
      }
      flush();
      rnd(2) ? two.accept() : two.reject();
      if (rnd(2)) mine.undo();
      flush();
      expect(two.changes, `run ${run}`).toEqual([]);
      const yes = rnd(3);
      if (yes === 2) {
        // one by one, with the store changing in between
        for (let guard = 50, c; (c = plan.changes[0]) && guard--; ) {
          rnd(2) ? plan.accept(c) : plan.reject(c);
          if (!rnd(3)) act(board);
          flush();
        }
      } else {
        const before = json(board), want = json(plan.store);
        yes ? plan.accept() : plan.reject();
        flush();
        expect(json(board), `run ${run}`).toEqual(yes ? want : before);
      }
      flush();
      expect(plan.changes, `run ${run}`).toEqual([]);
      expect(json(plan.store), `run ${run}`).toEqual(json(board));
      expect(json(two.store), `run ${run}`).toEqual(json(board));
      expect(new Set(board.tasks.map((t: any) => t.id)).size, `run ${run}`).toBe(board.tasks.length);
      plan.end();
      two.end();
    }
  });
});
