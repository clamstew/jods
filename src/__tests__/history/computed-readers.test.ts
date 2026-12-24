/** computed() values that read a history are right at any time, also when nothing listens to them. */
import { describe, expect, it, vi } from "vitest";
import { computed, onUpdate, store } from "../../index";
import { batch } from "../../batch";
import { JodsElement } from "../../element";
import { history } from "../../history";

const setup = () => {
  const counter = store({ count: 0 });
  const counterHistory = history(counter);
  counter.count = 1;
  counter.count = 2;
  return { counter, counterHistory };
};

describe("computed() values that read a history", () => {
  it("are up to date after every kind of change when nothing subscribes to them", () => {
    const { counter, counterHistory } = setup();
    const read = () =>
      [counterHistory.currentIndex, counterHistory.entries.length, counterHistory.canUndo, counterHistory.canRedo].join();
    const alone = computed(read);
    const state = computed(read); // `twice` listens to this one
    const twice = computed(() => `${state()} ${state()}`);
    const check = () => {
      expect(alone()).toBe(read());
      expect(state()).toBe(read());
      expect(twice()).toBe(`${read()} ${read()}`);
    };
    check();
    const steps = [
      () => counterHistory.travelTo(0),
      () => counterHistory.redo(),
      () => counterHistory.undo(),
      () => counter.count++,
      () => counter.count++,
      () => batch(counter, () => {
        counter.count++;
        check();
        counter.count++;
      }),
      () => counterHistory.undo(),
      () => counterHistory.clear(),
      () => counter.count++,
    ];
    for (const step of steps) {
      step();
      check();
    }
  });

  it("are up to date for each of two histories they read", () => {
    const a = setup();
    const b = setup();
    const both = computed(() => `${a.counterHistory.currentIndex},${b.counterHistory.currentIndex},${b.counter.count}`);
    expect(both()).toBe("2,2,2");
    a.counterHistory.undo();
    expect(both()).toBe("1,2,2");
    b.counterHistory.undo();
    expect(both()).toBe("1,1,1");
    b.counter.count = 9;
    a.counterHistory.redo();
    expect(both()).toBe("2,2,9");
  });

  it("run once per change, whether something subscribes or not", () => {
    for (const subscribed of [false, true]) {
      const { counter, counterHistory } = setup();
      const run = vi.fn(() => counterHistory.currentIndex);
      const index = computed(run);
      const seen: number[] = [];
      const stop = subscribed ? onUpdate(counter, () => void seen.push(index())) : () => {};
      index();
      for (const step of [() => counterHistory.undo(), () => counterHistory.redo(), () => counter.count++]) {
        run.mockClear();
        step();
        index();
        index();
        expect(run).toHaveBeenCalledTimes(1);
      }
      if (subscribed) expect(seen).toEqual([2, 1, 2, 3]);
      stop();
    }
  });

  it("do not run, and are let go, when nobody asks for them again", () => {
    const { counterHistory } = setup();
    const readers = (counterHistory as any).navSubs as Set<unknown>;
    const run = vi.fn(() => counterHistory.canUndo);
    for (let i = 0; i < 10; i++) computed(run)();
    expect(readers.size).toBe(10);
    run.mockClear();
    counterHistory.undo();
    expect(run).not.toHaveBeenCalled();
    expect(readers.size).toBe(0);
  });

  it("recover after they threw", () => {
    const { counterHistory } = setup();
    const label = computed(() => {
      if (!counterHistory.canUndo) throw new Error("nothing to undo");
      return counterHistory.currentIndex;
    });
    expect(label()).toBe(2);
    counterHistory.travelTo(0);
    expect(() => label()).toThrow("nothing to undo");
    counterHistory.redo();
    expect(label()).toBe(1);
  });

  it("are up to date again after the only subscriber left", () => {
    const { counter, counterHistory } = setup();
    const canUndo = computed(() => counterHistory.canUndo);
    const stop = onUpdate(counter, () => void canUndo());
    stop();
    counterHistory.travelTo(0);
    expect(canUndo()).toBe(false);
    counterHistory.redo();
    expect(canUndo()).toBe(true);
  });

  it("render() that reads canUndo and canRedo runs once per change and lets go on removal", async () => {
    const { counter, counterHistory } = setup();
    const canRedo = computed(() => counterHistory.canRedo);
    let renders = 0;
    class HistoryButtons extends JodsElement {
      render() {
        renders++;
        this.textContent = `${counterHistory.canUndo},${canRedo()}`;
      }
    }
    customElements.define("history-buttons", HistoryButtons);
    const el = document.createElement("history-buttons");
    document.body.append(el);
    const after = async (step: () => void) => {
      renders = 0;
      step();
      await new Promise((resolve) => setTimeout(resolve));
      return [el.textContent, renders];
    };
    expect(el.textContent).toBe("true,false");
    expect(await after(() => counterHistory.travelTo(0))).toEqual(["false,true", 1]);
    expect(await after(() => counterHistory.redo())).toEqual(["true,true", 1]);
    expect(await after(() => counter.count++)).toEqual(["true,false", 1]);
    el.remove();
    expect((await after(() => counterHistory.undo()))[1]).toBe(0);
    expect(canRedo()).toBe(true);
    counterHistory.redo();
    expect(canRedo()).toBe(false);
  });
});
