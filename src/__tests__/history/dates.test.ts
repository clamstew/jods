import { describe, expect, it } from "vitest";
import { computed, store } from "../../index";
import { history } from "../../history";
import { assign } from "../../core/store/engine";
import { diff } from "../../diff";

const changed = (steps: { state: any }[], i: number): any => diff(steps[i - 1].state, steps[i].state);

const day = (n: number) => new Date(Date.UTC(2027, 0, n));

describe("undo keeps a Date, Map and Set (#442)", () => {
  it("a Date in an item is still a Date, with the value of that step", () => {
    const todos: any = store({ items: [{ text: "Milk", due: day(1) }], open: day(9) });
    const h = history(todos);
    todos.items[0].due = day(2);
    todos.items[0].text = "Oat milk";
    h.undo();
    expect(todos.items[0].due.getTime()).toBe(day(2).getTime());
    expect(todos.open).toEqual(day(9));
    h.undo();
    expect(todos.items[0].due).toEqual(day(1));
    h.redo();
    expect(todos.items[0].due).toEqual(day(2));
  });

  it("a removed item comes back with its Date, also after the others moved", () => {
    const s: any = store({ items: [1, 2, 3].map((n) => ({ n, due: day(n) })) });
    const h = history(s);
    s.items.shift();
    s.items.reverse();
    h.undo();
    h.undo();
    expect(s.items.map((item: any) => item.due.getUTCDate())).toEqual([1, 2, 3]);
  });

  it("a Date that is changed in place does not change the steps before", () => {
    const due = day(1);
    const s: any = store({ due, n: 0 });
    const h = history(s);
    s.n = 1;
    due.setUTCDate(20);
    s.n = 2;
    h.undo();
    expect(s.due).toEqual(day(1));
    s.due.setUTCDate(25);
    h.undo();
    h.redo();
    expect(s.due).toEqual(day(1));
  });

  it("a Date that is invalid, removed or replaced by text", () => {
    const s: any = store<any>({ due: new Date(NaN), n: 0 });
    const h = history(s);
    s.n++;
    s.due = "soon";
    delete s.due;
    h.undo();
    expect(s.due).toBe("soon");
    h.undo();
    expect(s.due).toBeInstanceOf(Date);
    expect(s.due.getTime()).toBeNaN();
  });

  it("a Map and a Set stay the ones of the app", () => {
    const names = new Map([[1, "Ada"]]);
    const s: any = store({ names, tags: new Set(["a"]), list: [new Map()], n: 0 });
    const h = history(s);
    s.n = 1;
    names.set(2, "Grace");
    h.undo();
    expect(s.names.get(2)).toBe("Grace");
    expect(s.tags.has("a")).toBe(true);
    expect(s.list[0]).toBeInstanceOf(Map);
  });

  it("a Map that was replaced is not taken back by the undo of something else", () => {
    const s: any = store({ names: new Map([[1, "Ada"]]), n: 0 });
    const h = history(s);
    s.n = 1;
    s.names = new Map([[1, "Grace"]]);
    s.n = 2;
    h.undo();
    expect(s.names.get(1)).toBe("Grace");
  });

  it("a Map with a toJSON() comes back as itself, not inside its own text", () => {
    class Names extends Map<number, string> {
      toJSON() {
        return [...this];
      }
    }
    const names = new Names([[1, "Ada"]]);
    const s: any = store({ names, n: 0 });
    const h = history(s);
    s.n = 1;
    h.undo();
    expect(s.names).toBeInstanceOf(Names);
    expect([...s.names]).toEqual([[1, "Ada"]]);
  });

  it("a toJSON() that throws leaves nothing behind for the next step", () => {
    const names: any = new Map();
    names.toJSON = () => {
      throw new Error("no");
    };
    const s: any = store<any>({ text: "a", names: 0, n: 0 });
    const h = history(s);
    try {
      s.names = names;
    } catch {
      // the write that throws is not what this is about
    }
    s.names = 1;
    s.n = 2;
    h.undo();
    expect(s.text).toBe("a");
  });

  it("a step from before a value became a Date does not get the Date", () => {
    const at = day(1).toISOString();
    const s: any = store({ a: { at }, b: { at: null }, n: 0 } as any);
    const h = history(s);
    assign(s, { a: { at: day(1) }, b: { at: new Date(NaN) }, n: 1 });
    s.n = 2;
    h.undo();
    expect(s.a.at).toEqual(day(1));
    expect(s.b.at).toBeInstanceOf(Date);
    h.undo();
    expect(s.a.at).toBe(at);
    expect(s.b.at).toBe(null);
  });

  it("a Date from saved text, without a step of its own, stays a Date", () => {
    const s: any = store({ items: [{ due: day(1).toISOString() }], n: 0 } as any);
    const h = history(s);
    s.items[0].due = new Date(s.items[0].due);
    expect(h.entries.length).toBe(1);
    s.n = 1;
    h.undo();
    expect(s.items[0].due).toEqual(day(1));
  });

  it("a Date class that writes its time zone too: another zone is a step", () => {
    class ZonedDate extends Date {
      zone = "UTC";
      toJSON() {
        return `${this.toISOString()} ${this.zone}`;
      }
    }
    const zoned = (zone: string) => Object.assign(new ZonedDate(day(1)), { zone });
    const s: any = store({ due: zoned("UTC") });
    const h = history(s);
    s.due = zoned("Europe/Paris");
    expect(h.entries.length).toBe(2);
    expect(h.entries[1].state.due).toContain("Paris");
  });

  it("the entries hold text, as before, and computeds work again", () => {
    const s: any = store({ due: day(1), year: computed(() => s.due.getUTCFullYear()) });
    const h = history(s);
    s.due = new Date(Date.UTC(2030, 0, 1));
    expect(h.entries[0].state.due).toBe("2027-01-01T00:00:00.000Z");
    expect(changed(h.entries, 1)).toMatchObject({ due: { __new: "2030-01-01T00:00:00.000Z" } });
    h.undo();
    expect(s.year).toBe(2027);
  });
});
