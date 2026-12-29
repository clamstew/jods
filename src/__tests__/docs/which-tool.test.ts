import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { computed, json, onUpdate, store, flush } from "../../index";
import { batch } from "../../batch";
import { JodsElement } from "../../element";
import { history } from "../../history";
import { html } from "../../html";
import { persist } from "../../persist/local";

// The numbers and rules in docs/docs/guides/performance-best-practices.md.
const tick = () => new Promise<void>((r) => queueMicrotask(() => r()));
let n = 0;
const mount = (render: () => unknown, extra: object = {}) => {
  const count = { renders: 0 };
  class El extends JodsElement {
    render() {
      count.renders++;
      flush();
      return render() as any;
    }
  }
  El.define(`x-which-tool-${n++}`);
  const el = Object.assign(new El(), extra);
  document.body.append(el);
  flush();
  return { el, count };
};

afterEach(() => {
  document.body.textContent = "";
  flush();
  localStorage.clear();
  flush();
});

describe("change the thing you mean", () => {
  it("a write to one key renders its readers; a copy renders them all", async () => {
    const s = store({ votes: Object.fromEntries([...Array(500).keys()].map((i) => ["p" + i, 0])) as Record<string, number> });
    const rows = [...Array(500).keys()].map((i) => mount(() => html`<b>${s.votes["p" + i]}</b>`));
    const renders = () => rows.reduce((sum, row) => sum + row.count.renders, 0);
    const start = renders();
    s.votes.p7++;
    await tick();
    const one = renders() - start;
    s.votes = { ...s.votes, p7: 9 };
    await tick();
    const all = renders() - start - one;
    flush();
    expect([one, all]).toEqual([1, 500]);
  });
});

describe("batch", () => {
  it("several writes in one event are one render without batch()", async () => {
    const s = store({ a: 0, b: 0, c: 0 });
    const { el, count } = mount(() => html`${s.a}${s.b}${s.c}`);
    s.a = 1; s.b = 1; s.c = 1;
    await tick();
    expect([count.renders, el.textContent]).toEqual([2, "111"]);
  });
  it("onUpdate runs once after all writes of a turn, or at the end of batch()", () => {
    const s = store({ a: 0, b: 0, c: 0 });
    const seen = vi.fn();
    onUpdate(s, seen);
    seen.mockClear();
    s.a = 1; s.b = 1; s.c = 1;
    expect(seen).toHaveBeenCalledTimes(0);
    flush();
    expect(seen).toHaveBeenCalledTimes(1);
    batch(s, () => { s.a = 2; s.b = 2; s.c = 2; });
    expect(seen).toHaveBeenCalledTimes(2);
  });
});

describe("undo and save", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());
  const type = (s: { text: string }) => { for (const c of "hello") s.text += c; };
  it("history: one step per key, or per pause with throttleMs", () => {
    const s = store({ text: "" });
    const each = history(s);
    const paused = history(s, { throttleMs: 300 });
    type(s);
    vi.advanceTimersByTime(300);
    flush();
    expect([each.currentIndex, paused.currentIndex]).toEqual([1, 1]);
  });
  it("persist writes once per pause", () => {
    const s = store({ text: "" });
    const set = vi.spyOn(Storage.prototype, "setItem");
    persist(s, "k");
    flush();
    set.mockClear();
    flush();
    type(s);
    flush();
    vi.advanceTimersByTime(1000);
    expect(set).toHaveBeenCalledTimes(1);
    set.mockRestore();
    flush();
  });
});

describe("json(store)", () => {
  // If this starts to fail, the warning in the guide can go.
  it("is followed in render(), from 5.0 on", async () => {
    const s = store({ list: [{ n: 1 }] });
    const { el } = mount(() => html`${json(s).list[0].n}`);
    s.list[0].n = 2;
    await tick();
    expect(el.textContent).toBe("2");
  });
  it("is fine inside computed()", async () => {
    const s = store({ list: [{ n: 1 }], total: 0 as any });
    s.total = computed(() => json(s).list.reduce((a, row) => a + row.n, 0));
    const { el } = mount(() => html`${s.total}`);
    s.list[0].n = 2;
    s.list.push({ n: 5 });
    await tick();
    expect(el.textContent).toBe("7");
  });
});
