import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { flush, store, type Store } from "../../index";
import { sync, type Link } from "../../live";
import { serve } from "../../live/server";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const tasks = (n: number) => Array.from({ length: n }, (_, i) => ({ id: "task-" + i, text: "Buy something for the party " + i, done: false }));
const seconds = (n: number) => {
  flush();
  vi.advanceTimersByTime(n * 1000);
};
const stops: (() => void)[] = [];
afterEach(() => stops.splice(0).forEach((stop) => stop()));

/**
 * A line that carries `speed` characters a second. dead: nothing arrives any more, and nobody hears of that, like in a tunnel. A connection
 * that begins then never opens. stopped: the page has stopped and reads nothing, so all waits on the server.
 */
const line = (server: Store<any>, speed: number) => {
  const net = { speed, dials: 0, dead: false, stopped: false, closed: 0, sent: 0 };
  const dial = (): Link => {
    net.dials++;
    const end = () => {
      const on: Record<string, ((event: any) => void)[]> = { message: [], open: [], close: [] };
      let free = 0, waits = 0;
      return {
        readyState: 0, other: undefined as any,
        get bufferedAmount() {
          return waits;
        },
        addEventListener: (type: string, fn: any) => void on[type].push(fn),
        fire: (type: string, event?: any) => on[type].forEach((fn) => fn(event)),
        send(text: string) {
          free = Math.max(free, Date.now()) + (text.length / net.speed) * 1000;
          waits += text.length;
          const arrive = (): void => {
            if (net.dead || this.readyState !== 1) return;
            if (net.stopped) return void setTimeout(arrive, 1000);
            waits -= text.length;
            this.other.fire("message", { data: text });
          };
          setTimeout(arrive, free - Date.now());
        },
        close() {
          if (this.readyState === 3) return;
          const was = this.readyState;
          this.readyState = this.other.readyState = 3;
          this.fire("close");
          const hear = (): void => (net.stopped ? void setTimeout(hear, 1000) : this.other.fire("close"));
          if (was) hear();
        },
      };
    };
    const page = end(), there = end();
    page.other = there;
    there.other = page;
    const { close, send } = there;
    there.close = () => (net.closed++, close.call(there));
    there.send = (text) => (net.sent++, send.call(there, text));
    setTimeout(() => {
      if (net.dead || page.readyState) return;
      page.readyState = there.readyState = 1;
      serve(server, there as any);
      page.fire("open");
    }, 100);
    return page as any;
  };
  const connect = (mine: Store<any>) => {
    const stop = sync(mine, dial);
    stops.push(stop);
    return stop;
  };
  return { net, connect };
};

it("loads a long list over a slow line, and then stays connected", () => {
  const board = store({ tasks: tasks(5000) }), mine = store({ tasks: [] as any[] }), { net, connect } = line(board, 10_000), link = connect(mine);
  seconds(120);
  expect(mine.tasks.length).toBe(5000);
  expect(link.open).toBe(true);
  expect(net.dials).toBeLessThan(4);
  const { dials } = net;
  seconds(600);
  expect(net.dials).toBe(dials);
});

it("sends a long text over a slow line", () => {
  const board = store({ title: "", tasks: tasks(3) }), mine = store({ title: "", tasks: [] as any[] }), { net, connect } = line(board, 10_000), link = connect(mine);
  seconds(1);
  expect(link.open).toBe(true);
  mine.title = "x".repeat(400_000);
  flush();
  expect(link.waiting).toBe(1);
  seconds(180);
  expect(board.title.length).toBe(400_000);
  expect(link.waiting).toBe(0);
  expect(net.dials).toBeLessThan(4);
  const { dials } = net;
  seconds(600);
  expect(net.dials).toBe(dials);
});

it("notices a dead connection as soon as before, also after a slow one", () => {
  const board = store({ tasks: tasks(5000) }), mine = store({ tasks: [] as any[] }), { net, connect } = line(board, 10_000), link = connect(mine);
  seconds(120);
  for (let tunnel = 0; tunnel < 4; tunnel++) {
    net.dead = true;
    seconds(31);
    expect(link.open).toBe(false);
    // In a tunnel each try ends after 30 seconds at most, so it is back soon after that
    const { dials } = net;
    seconds(300);
    expect(net.dials).toBeGreaterThan(dials + 7);
    net.dead = false;
    seconds(45);
    expect(link.open).toBe(true);
  }
});

it("does not keep more than some megabytes for a page that has stopped", () => {
  const board = store({ title: "", tasks: tasks(100) }), mine = store({ title: "", tasks: [] as any[] }), other = store({ title: "", tasks: [] as any[] });
  const { net, connect } = line(board, 1e9), { net: well, connect: join } = line(board, 1e9), link = connect(mine);
  join(other);
  seconds(1);
  net.stopped = true;
  for (let i = 0; i < 60; i++) {
    board.title = i + "x".repeat(100_000);
    seconds(0.1);
  }
  expect(net.closed).toBe(1);
  expect(net.sent).toBeLessThan(45);
  expect([other.title === board.title, well.closed]).toEqual([true, 0]);
  // It wakes up, hears that the connection is closed, and comes again
  net.stopped = false;
  seconds(10);
  expect([mine.title === board.title, link.open]).toEqual([true, true]);
});

it("brings all to a page that was closed because very much came at once", () => {
  const board = store({ title: "", tasks: tasks(100) }), mine = store({ title: "", tasks: [] as any[] }), { net, connect } = line(board, 1e9), link = connect(mine);
  seconds(1);
  for (let i = 0; i < 60; i++) {
    board.tasks.push({ id: "new-" + i, text: "x".repeat(100_000), done: false });
    flush();
  }
  expect(net.closed).toBe(1);
  seconds(10);
  expect([mine.tasks.length, link.open, net.dials]).toEqual([160, true, 2]);
});

it("gives a page the time to read a long list", () => {
  const board = store({ title: "", tasks: tasks(80_000) }), mine = store({ title: "", tasks: [] as any[] }), { net, connect } = line(board, 500_000), link = connect(mine);
  seconds(1);
  for (let i = 0; i < 50; i++) {
    board.title = "Title " + i;
    seconds(0.2);
  }
  seconds(20);
  expect([mine.tasks.length, mine.title, link.open]).toEqual([80_000, board.title, true]);
  expect([net.dials, net.closed]).toEqual([1, 0]);
});
