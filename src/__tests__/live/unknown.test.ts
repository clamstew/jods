// The code of a server can know less than the code of a page: `store({})`, or the version before. Then the page gives it what it begins with
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flush, json, store, type Store } from "../..";
import { persist, sync } from "../../live";
import { serve } from "../../live/server";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  localStorage.clear();
  vi.useRealTimers();
});

const line = (): any => ({ readyState: 0, on: {} as any, addEventListener(type: string, f: any) { this.on[type] = f; }, removeEventListener() {}, close() {} });
/** A page that begins with this. meet(): from now on it is connected to this server, until cut(). */
const page = (data: object, saved?: boolean) => {
  const s: any = store(data);
  let here = line();
  if (saved) persist(s, "app");
  sync(s, () => here);
  return {
    s,
    cut() {
      const old = here;
      here = line();
      old.readyState = 3;
      old.on.close();
    },
    meet(server: Store<any>) {
      vi.advanceTimersByTime(8000); // so it has dialled again
      const mine = here, there = line();
      mine.send = (data: string) => there.on.message({ data });
      there.send = (data: string) => mine.on.message({ data });
      mine.readyState = there.readyState = 1;
      serve(server, there);
      mine.on.open();
      flush();
    },
  };
};

describe.each([
  ["nothing", {}],
  ["another list", { notes: [] }],
])("the server knows %s", (_, known) => {
  const empty = () => ({ ...json(known) });

  it("gets the list, and what was done before its first answer", () => {
    const a = page({ todos: [] }), b = page({ todos: [] }), server: any = store(empty());
    a.s.todos.push({ id: "1", text: "Milk" });
    a.s.todos[0].text = "Oat milk";
    flush();
    a.meet(server);
    b.meet(server);
    expect(json(server.todos)).toEqual([{ id: "1", text: "Oat milk" }]);
    expect(json(b.s.todos)).toEqual(json(server.todos));
    b.s.todos.push({ id: "2", text: "Bread" });
    flush();
    expect(a.s.todos).toHaveLength(2);
  });

  it.each([false, true])("starts anew: the page still has its list, and what the server had not heard of. Saved: %s", (saved) => {
    const a = page({ todos: [], user: { name: "" } }, saved);
    a.meet(store(empty()));
    a.s.todos.push({ id: "1", text: "the first server has this" });
    flush();
    a.cut();
    a.s.user.name = "Ann";
    flush();
    const next: any = store(empty());
    a.meet(next);
    // What only the first server had is gone with it
    expect(json(a.s)).toEqual({ ...empty(), todos: [], user: { name: "Ann" } });
    expect(json(next)).toEqual(json(a.s));
    a.s.todos.push({ id: "2", text: "Bread" });
    flush();
    expect(json(next.todos)).toEqual(json(a.s.todos));
    expect(json(next.todos)).toContainEqual({ id: "2", text: "Bread" });
  });
});

it("a page of the next version has one more list, and somebody used it before the first answer", () => {
  const server: any = store({ todos: [] }), old = page({ todos: [] }), next = page({ todos: [], tags: [{ id: "t", name: "home" }] });
  old.meet(server);
  next.s.tags[0].name = "work";
  next.s.tags.push({ id: "u", name: "garden" });
  flush();
  next.meet(server);
  const tags = [{ id: "t", name: "work" }, { id: "u", name: "garden" }];
  expect(json(server.tags)).toEqual(tags);
  expect(json(next.s.tags)).toEqual(tags);
  expect(json(old.s.tags)).toEqual(tags);
});
