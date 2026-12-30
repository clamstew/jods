import { afterEach, describe, expect, it, vi } from "vitest";
import { computed, flush, json, onUpdate, store } from "../..";
import { draft } from "../../draft";
import { JodsElement } from "../../element";
import { history } from "../../history";
import { html } from "../../html";
import { sync } from "../../live";
import { serve } from "../../live/server";
import { persist } from "../../persist";

const make = () => store({ title: "Friday", tasks: [{ id: "a", text: "Shop", done: false }, { id: "b", text: "Cook", done: false }, { id: "c", text: "Eat", done: false }] as any[] });
/** Short: what waits, for example "set tasks a text: Shop → Buy" */
const waits = (plan: any) => plan.changes.map((c: any) => `${c.kind} ${c.path.join(" ")}` + (c.kind === "set" ? `: ${c.was} → ${c.is}` : ""));
const texts = (s: any) => s.tasks.map((task: any) => task.text).join();
afterEach(() => [localStorage, sessionStorage].forEach((storage) => storage.clear()));

describe("draft()", () => {
  it("is a copy: nobody hears of what is changed in it", () => {
    const board = make(), plan = draft(board), heard = vi.fn();
    onUpdate(board, heard);
    heard.mockClear();
    expect(json(plan.store)).toEqual(json(board));
    expect(plan.changes).toEqual([]);
    plan.store.title = "Saturday";
    plan.store.tasks[0].text = "Buy";
    plan.store.tasks.splice(1, 1);
    plan.store.tasks.push({ id: "d", text: "Sleep" });
    flush();
    expect(heard).not.toHaveBeenCalled();
    expect(texts(board)).toBe("Shop,Cook,Eat");
    expect(waits(plan)).toEqual(["set title: Friday → Saturday", "set tasks a text: Shop → Buy", "remove tasks b", "add tasks d"]);
    expect(plan.changes[2]).toMatchObject({ was: { text: "Cook" }, is: undefined });
    expect(plan.changes[3]).toMatchObject({ was: undefined, is: { text: "Sleep" } });
  });

  it("accept() puts all of it into the store, as one undo step. reject() takes all of it away", () => {
    const board = make(), plan = draft(board), undo = history(board), before = json(board);
    const { store: copy } = plan;
    copy.title = "Saturday";
    copy.tasks.push({ id: "d", text: "Sleep" });
    plan.accept();
    expect(board).toMatchObject({ title: "Saturday", tasks: [{}, {}, {}, { text: "Sleep" }] });
    expect(plan.changes).toEqual([]);
    undo.undo();
    expect(json(board)).toEqual(before);
    expect(json(copy)).toEqual(before);
    copy.title = "Sunday";
    plan.reject();
    expect(copy.title).toBe("Friday");
    expect(plan.changes).toEqual([]);
  });

  it("each change can be accepted or rejected by itself", () => {
    const board = make(), plan = draft(board);
    plan.store.tasks[0].text = "Buy";
    plan.store.tasks[0].done = true;
    plan.store.tasks.splice(1, 1);
    plan.store.tasks.unshift({ id: "d", text: "Sleep" });
    const [text, done, gone, came] = plan.changes;
    plan.accept(done);
    plan.reject(gone);
    expect(waits(plan)).toEqual(["set tasks a text: Shop → Buy", "add tasks d"]);
    plan.accept(came);
    expect(texts(board)).toBe("Sleep,Shop,Cook,Eat");
    expect(board.tasks[1].done).toBe(true);
    plan.reject(text);
    expect(plan.changes).toEqual([]);
    expect(texts(plan.store)).toBe("Sleep,Shop,Cook,Eat");
    plan.accept(gone); // it is no change any more: nothing happens
    expect(texts(board)).toBe("Sleep,Shop,Cook,Eat");
  });

  it("follows the store. What the draft has changed stays, and `was` says what the store has now", () => {
    const board = make(), plan = draft(board);
    plan.store.tasks[0].text = "Buy";
    board.tasks[0].text = "Shop at the market";
    board.tasks[1].text = "Bake";
    board.tasks.push({ id: "e", text: "Dance" });
    flush();
    expect(texts(plan.store)).toBe("Buy,Bake,Eat,Dance");
    expect(waits(plan)).toEqual(["set tasks a text: Shop at the market → Buy"]);
    board.tasks[0].text = "Buy"; // somebody does the same
    flush();
    expect(plan.changes).toEqual([]);
    board.tasks[0].text = "Buy bread";
    flush();
    expect(texts(plan.store)).toBe("Buy bread,Bake,Eat,Dance");
  });

  it("a row that is gone from the store has no changes any more. A row that the draft takes out can change in the store", () => {
    const board = make(), plan = draft(board);
    plan.store.tasks[0].text = "Buy";
    plan.store.tasks.splice(1, 1);
    board.tasks[1].text = "Bake";
    board.tasks.splice(0, 1);
    flush();
    expect(waits(plan)).toEqual(["remove tasks b"]);
    expect(plan.changes[0].was.text).toBe("Bake");
    plan.accept();
    expect(texts(board)).toBe("Eat");
  });

  it("another order is one change. A new row of somebody else stays behind the one that it was behind", () => {
    const board = make(), plan = draft(board);
    plan.store.tasks.sort((a, b) => (a.text < b.text ? -1 : 1));
    board.tasks.splice(1, 0, { id: "x", text: "Call" });
    flush();
    expect(waits(plan)).toEqual(["order tasks"]);
    plan.accept(plan.changes[0]);
    expect(texts(board)).toBe("Cook,Eat,Shop,Call");
    flush();
    expect(plan.changes).toEqual([]);
  });

  it("an agent gives all of it back as JSON, and only what is different waits", () => {
    const board = make(), plan = draft(board);
    const answer = `{"title":"Friday","tasks":[{"id":"a","text":"Shop","done":true},{"id":"c","text":"Eat","done":false},{"id":"n1","text":"Invite Ann","done":false}]}`;
    Object.assign(plan.store, JSON.parse(answer));
    expect(waits(plan)).toEqual(["set tasks a done: false → true", "remove tasks b", "add tasks n1"]);
    const { a } = Object.fromEntries(board.tasks.map((task) => [task.id, task]));
    plan.accept();
    expect(board.tasks[0]).toBe(a); // the same row, so a page keeps its element
  });

  it("a form with Save and Cancel, for one row", () => {
    const board = make(), form = draft(board.tasks[0]);
    form.store.text = "Buy";
    board.tasks[0].done = true;
    board.title = "Saturday";
    flush();
    expect(waits(form)).toEqual(["set text: Shop → Buy"]);
    form.reject();
    expect(form.store).toMatchObject({ text: "Shop", done: true });
    form.store.text = "Bake";
    form.accept();
    expect(texts(board)).toBe("Bake,Cook,Eat");
  });

  it("tags are known by themselves. Another list without ids is one change", () => {
    const board = store({ tags: ["red", "blue"], points: [{ x: 1 }, { x: 1 }], one: [{ x: 1 }] }), plan = draft(board);
    plan.store.tags.push("green");
    board.tags.shift();
    plan.store.points[1].x = plan.store.one[0].x = 2;
    flush();
    expect(waits(plan).map((text: string) => text.split(":")[0])).toEqual(["add tags green", "set points", "set one"]);
    plan.accept();
    expect(json(board)).toEqual({ tags: ["blue", "green"], points: [{ x: 1 }, { x: 2 }], one: [{ x: 2 }] });
    plan.store.points[0].x = 5;
    expect(board.points[0].x).toBe(1);
  });

  it("keys that come and go, a date, a function, and null", () => {
    const board = store<any>({ due: new Date(0), note: "x", none: null, hello: () => 1, deep: { a: { b: 1 } } }), plan = draft(board);
    plan.store.due = new Date(5);
    delete plan.store.note;
    plan.store.color = "red";
    plan.store.none = 0;
    plan.store.deep = { a: { b: 1, c: 2 } };
    expect(plan.changes.map((c) => `${c.kind} ${c.path.join(".")}`)).toEqual(["set due", "remove note", "set none", "add deep.a.c", "add color"]);
    plan.accept();
    expect(board).toMatchObject({ due: new Date(5), none: 0, color: "red", deep: { a: { b: 1, c: 2 } } });
    expect("note" in board).toBe(false);
    expect(plan.store.hello()).toBe(1);
  });

  it("a getter works in the draft too. Computed keys come with a store of your own", () => {
    const withOpen = () => {
      const s = store<any>({ tasks: [], get count() { return this.tasks.length; } });
      s.open = computed(() => s.tasks.filter((task: any) => !task.done).length);
      return s;
    };
    const board = withOpen();
    board.tasks.push({ id: 1, done: false });
    const plan = draft(board, withOpen()), other = draft(board);
    for (const { store } of [plan, other]) store.tasks.push({ id: 2, done: false });
    expect([board.open, plan.store.open, board.count, plan.store.count, other.store.count]).toEqual([1, 2, 1, 2, 2]);
    expect("open" in other.store).toBe(false); // it would count what is in the board
    expect(waits(plan)).toEqual(["add tasks 2"]);
    expect(waits(other)).toEqual(["add tasks 2"]);
    plan.store.tasks[0].done = true;
    expect(waits(plan)).toEqual(["set tasks 1 done: false → true", "add tasks 2"]);
    plan.accept();
    expect([board.open, plan.store.open]).toEqual([1, 1]);
  });

  it("a getter in a row is no data, and it comes along with a new row", () => {
    const row = (id: number) => ({ id, price: 2, count: 3, get sum() { return this.price * this.count; } });
    const board = store({ rows: [row(1)] }), plan = draft(board);
    plan.store.rows[0].count = 4;
    plan.store.rows.push(row(2));
    expect(plan.store.rows[0].sum).toBe(8);
    expect(waits(plan)).toEqual(["set rows 1 count: 3 → 4", "add rows 2"]);
    plan.accept(plan.changes[1]);
    board.rows[1].count = 5;
    expect(board.rows.map((x) => x.sum)).toEqual([6, 10]);
  });

  it("a list without ids that both have changed stays as the draft has it", () => {
    const board = store({ points: [1, 1, 2] }), plan = draft(board);
    plan.store.points[2] = 5;
    board.points[0] = 7;
    board.points.push(8);
    flush();
    expect(json(plan.store).points).toEqual([1, 1, 5]);
    plan.reject();
    expect(json(plan.store).points).toEqual([7, 1, 2, 8]);
  });

  it("render() and subscribers follow the changes", () => {
    const board = make(), plan = draft(board);
    class DraftView extends JodsElement {
      render() {
        return html`${plan.changes.map((c) => html`<li key=${c.path.join()}>${c.kind} ${c.was} ${c.is}</li>`)}`;
      }
    }
    DraftView.define("draft-view");
    const element = document.body.appendChild(document.createElement("draft-view")), shows = () => (flush(), element.textContent);
    expect(shows()).toBe("");
    plan.store.title = "Saturday";
    expect(shows()).toBe("set Friday Saturday");
    board.title = "Sunday";
    expect(shows()).toBe("set Sunday Saturday");
    plan.accept();
    expect(shows()).toBe("");
    element.remove();
  });

  it("other people see what was accepted, and the draft what they do", async () => {
    const [here, there] = [make(), make()], channel = new MessageChannel(), ends = [sync(here, channel.port1 as any), sync(there, channel.port2 as any)];
    const wait = () => new Promise((go) => setTimeout(go, 30));
    await wait();
    const plan = draft(here);
    plan.store.tasks[0].text = "Buy";
    there.tasks[1].text = "Bake";
    await wait();
    expect(texts(there)).toBe("Shop,Bake,Eat");
    expect(texts(plan.store)).toBe("Buy,Bake,Eat");
    plan.accept();
    await wait();
    expect(texts(there)).toBe("Buy,Bake,Eat");
    ends.forEach((end) => end());
    channel.port1.close();
  });

  it("what was accepted is saved, what waits is not", () => {
    const board = make(), end = persist(board, "board"), plan = draft(board);
    plan.store.title = "Saturday";
    flush();
    expect(localStorage.board).toBeUndefined();
    plan.accept();
    flush();
    expect(localStorage.board).toContain("Saturday");
    end();
  });

  it("a draft of a draft: each accept goes one level up", () => {
    const board = make(), plan = draft(board), idea = draft(plan.store);
    idea.store.title = "Saturday";
    expect([idea.changes.length, plan.changes.length]).toEqual([1, 0]);
    idea.accept();
    expect([board.title, plan.store.title]).toEqual(["Friday", "Saturday"]);
    board.tasks[0].text = "Buy";
    flush();
    expect(texts(idea.store)).toBe("Buy,Cook,Eat");
  });

  it("after end() it does not follow the store any more", () => {
    const board = make(), plan = draft(board);
    plan.end();
    board.title = "Saturday";
    flush();
    expect(plan.store.title).toBe("Friday");
  });

  it("takes over what an agent has changed, and nothing else: others went on while it was thinking", () => {
    const board = make(), plan = draft(board);
    const asked = json(plan.store), answer = JSON.parse(JSON.stringify(asked));
    // Meanwhile
    board.title = "Saturday";
    board.tasks[1].text = "Cook rice";
    board.tasks.splice(2, 1);
    board.tasks.push({ id: "d", text: "Dance", done: false });
    flush();
    // It answers with all that it got. The last row it did not touch, and nobody knows that it is gone
    answer.tasks[0].text = "Buy";
    answer.tasks[1].done = true;
    answer.tasks.push({ id: "e", text: "Invite Ann", done: false });
    plan.propose(answer, asked);
    expect(waits(plan)).toEqual(["set tasks a text: Shop → Buy", "set tasks b done: false → true", "add tasks e"]);
    plan.accept();
    expect(texts(board).split(",").sort()).toEqual(["Buy", "Cook rice", "Dance", "Invite Ann"]);
    expect(board.title).toBe("Saturday");
    expect(board.tasks[1]).toEqual({ id: "b", text: "Cook rice", done: true });
  });

  it("shows what an agent proposes next to what somebody wrote there meanwhile", () => {
    const board = make(), plan = draft(board), asked = json(plan.store);
    board.tasks[0].text = "Shop for six";
    flush();
    plan.propose({ ...asked, tasks: asked.tasks.map((task: any) => (task.id === "a" ? { ...task, text: "Buy" } : task)) }, asked);
    expect(waits(plan)).toEqual(["set tasks a text: Shop for six → Buy"]);
  });

  it("proposes all that is different, if nobody says what the agent was asked", () => {
    const board = make(), plan = draft(board);
    board.title = "Saturday";
    flush();
    plan.propose({ title: "Friday", tasks: json(board).tasks });
    expect(waits(plan)).toEqual(["set title: Saturday → Friday"]);
    plan.propose(json(board)); // it has thought again
    expect(plan.changes).toEqual([]);
    plan.propose({ tasks: [] } as any); // what it leaves out is gone
    expect(json(plan.store)).toEqual({ tasks: [] });
    expect(plan.changes[0]).toMatchObject({ path: ["title"], kind: "remove" });
  });

  it.each([["a text", "Sorry, I can not do that"], ["nothing", null], ["a list", [{ id: "a" }]]])("does not take %s for an answer", (_, answer: any) => {
    const board = make(), plan = draft(board);
    expect(() => plan.propose(answer, json(board))).toThrow("propose() needs data");
    expect(plan.changes).toEqual([]);
  });

  it("keeps what it proposes over a reload, if it is saved like any other store", () => {
    const open = () => {
      const board = make();
      persist(board, "board");
      const plan = draft(board);
      persist(plan.store, "plan", sessionStorage);
      return { board, plan };
    };
    const { board, plan } = open();
    plan.store.tasks[0].text = "Buy";
    plan.store.tasks.push({ id: "d", text: "Invite Ann", done: false });
    flush();
    board.tasks[1].done = true;
    flush();
    // the page is loaded again
    const next = open();
    expect(waits(next.plan)).toEqual(["set tasks a text: Shop → Buy", "add tasks d"]);
    next.plan.accept();
    expect(json(next.board)).toEqual({ title: "Friday", tasks: [{ id: "a", text: "Buy", done: false }, { id: "b", text: "Cook", done: true }, { id: "c", text: "Eat", done: false }, { id: "d", text: "Invite Ann", done: false }] });
    expect(next.plan.changes).toEqual([]);
  });
});

describe("draft() and undo", () => {
  it("undo in the draft takes back what was done there, not what somebody else did in the store", () => {
    const board = make(), plan = draft(board), undo = history(plan.store), { store: copy } = plan;
    copy.tasks[0].text = "Buy";
    flush();
    board.tasks[1].text = "Bake";
    board.tasks.push({ id: "e", text: "Dance" });
    flush();
    copy.tasks.push({ id: "d", text: "Sleep" });
    flush();
    undo.undo();
    expect(texts(copy)).toBe("Buy,Bake,Eat,Dance");
    undo.undo();
    expect(texts(copy)).toBe("Shop,Bake,Eat,Dance");
    expect([undo.canUndo, plan.changes.length]).toEqual([false, 0]);
    undo.redo();
    expect(waits(plan)).toEqual(["set tasks a text: Shop → Buy"]);
  });
});

describe("an agent on the server, a person on a page", () => {
  it("what the agent proposes is rows of the shared store, and the answer comes back in them", async () => {
    const ends = [0, 1].map((): any => ({ readyState: 1, hears: [], send(text: string) { queueMicrotask(() => ends[+(this === ends[0])].hears.forEach((f: any) => f({ data: text }))); }, close() {}, addEventListener(type: string, f: any) { if (type === "message") this.hears.push(f); }, removeEventListener() {} }));
    const wait = () => new Promise((go) => setTimeout(go, 30));
    // The server
    const board = store<any>({ tasks: json(make()).tasks, proposals: [] }), plan = draft(board);
    const show = () => void (board.proposals = plan.changes.map((change) => ({ ...change, id: change.kind + change.path })));
    onUpdate(board, () => {
      const answered = board.proposals.filter((p: any) => p.answer !== undefined);
      for (const p of answered) plan[p.answer ? "accept" : "reject"](p);
      if (answered.length) show();
    });
    serve(board, ends[1], { canWrite: ([list, , key]) => list === "tasks" || (list === "proposals" && key === "answer") });
    // The page
    const page = store<any>({ tasks: [], proposals: [] }), end = sync(page, () => ends[0]);
    // The agent
    plan.store.tasks[0].text = "Shop for Friday";
    plan.store.tasks.splice(2, 1);
    plan.store.tasks.push({ id: "n", text: "Invite Ann", done: false });
    show();
    await wait();
    expect(texts(page)).toBe("Shop,Cook,Eat");
    expect(page.proposals.map((p: any) => [p.kind, p.was?.text ?? p.was, p.is?.text ?? p.is])).toEqual([["set", "Shop", "Shop for Friday"], ["remove", "Eat", undefined], ["add", undefined, "Invite Ann"]]);
    page.proposals[0].answer = true;
    page.proposals[1].answer = false;
    page.tasks[1].done = true;
    await wait();
    expect(texts(page)).toBe("Shop for Friday,Cook,Eat");
    expect([page.tasks[1].done, page.proposals.length]).toEqual([true, 1]);
    page.proposals[0].answer = true;
    await wait();
    expect(texts(board)).toBe("Shop for Friday,Cook,Eat,Invite Ann");
    expect(json(page)).toEqual(json(board));
    expect(board.proposals).toEqual([]);
    end();
  });
});
