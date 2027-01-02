import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flush, store } from "../..";
import { persist, sync } from "../../live";
import { serve } from "../../live/server";

/**
 * Devices with a wrong clock. Whose text stays is about when it was written, not about whose clock is ahead.
 * `time` is the right time. Each device has its own: whatever it does runs in `on(device, …)`.
 */
const minute = 6e4;
let time = 0, off = 0, texts = 0;
const on = <T>(device: { off: number }, fn: () => T): T => {
  const before = off;
  off = device.off;
  try {
    return fn();
  } finally {
    off = before;
  }
};
const later = (minutes: number) => void (time += minutes * minute);

const server = () => {
  const board = store({ tasks: [{ id: "a", text: "start" }], note: "" });
  serve(board, { addEventListener() {}, send() {} } as any);
  return board;
};
/** A page that shares its board from the beginning, but it is offline until connect(), and again after close(). */
const page = (minutesAhead: number, storage?: Storage) => {
  const device = { off: minutesAhead * minute }, board = store({ tasks: [{ id: "a", text: "start" }], note: "" });
  const line = (who: { off: number }, readyState: number): any => ({ who, readyState, on: {} as any, addEventListener(type: string, f: any) { this.on[type] = f; }, removeEventListener() {}, send() {}, close() {} });
  let here = line(device, 0), saved: any;
  const link = on(device, () => {
    if (storage) saved = persist(board, "board", storage);
    return sync(board, () => here);
  });
  const change = (next: any) => {
    const { close } = here.on;
    here = next;
    on(device, () => (close(), vi.advanceTimersByTime(8000))); // it dials again
  };
  const mail: (() => void)[] = [];
  const go = () => {
    while (mail[0]) {
      mail.shift()!();
      flush();
    }
  };
  return {
    board, link, go,
    write: (text: string) => on(device, () => ((board.tasks[0].text = text), flush())),
    /** asleep: the page has asked, but reads the answer only when somebody calls go(). Gives back the end of the server */
    connect(host: any, asleep = false) {
      const ends = [line(device, 1), line({ off: 0 }, 1)];
      ends.forEach((end, i) => (end.send = (data: string) => void mail.push(() => on(ends[1 - i].who, () => ends[1 - i].on.message({ data })))));
      on({ off: 0 }, () => serve(host, ends[1]));
      change(ends[0]);
      if (asleep) mail.shift()!();
      else go();
      return ends[1];
    },
    close: () => change(line(device, 0)),
    leave: () => on(device, () => (link(), saved?.())),
  };
};
const shelf = (): Storage => {
  const all = new Map<string, string>();
  return { get length() { return all.size; }, key: (i: number) => [...all.keys()][i] ?? null, getItem: (k: string) => all.get(k) ?? null, setItem: (k: string, v: string) => void all.set(k, v), removeItem: (k: string) => void all.delete(k), clear: () => all.clear() } as any;
};

beforeEach(() => {
  time = 1767000000000;
  off = 0;
  vi.useFakeTimers();
  vi.spyOn(Date, "now").mockImplementation(() => time + off);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe.each([[10], [-60], [1500], [0]])("jods/live on a device whose clock is off by %i minutes", (ahead) => {
  /** Both write, five minutes after each other. The later text has to stay. */
  const both = (host: any, one: ReturnType<typeof page>, first: string) => {
    const n = ++texts, writes = [() => one.write("page " + n), () => ((host.tasks[0].text = "server " + n), flush())];
    if (first === "server") writes.reverse();
    later(1);
    writes[0]();
    later(5);
    writes[1]();
    later(1);
    one.connect(host);
    const last = (first === "page" ? "server " : "page ") + n;
    expect([first, host.tasks[0].text, one.board.tasks[0].text, one.link.waiting]).toEqual([first, last, last, 0]);
    one.close();
  };

  it.each(["page", "server"])("offline, before it has ever heard of the server. First writes the %s", (first) => {
    both(server(), page(ahead), first);
  });

  it.each(["page", "server"])("offline again, and once more after a reload. First writes the %s", (first) => {
    const host = server(), storage = shelf(), one = page(ahead, storage);
    one.connect(host);
    one.close();
    both(host, one, first);
    one.leave();
    both(host, page(ahead, storage), first);
  });

  it("while it is connected, each text comes after the one before", () => {
    const host = server(), one = page(ahead);
    one.connect(host);
    for (let i = 0; i < 5; i++) {
      one.write("page " + i);
      one.go();
      expect(host.tasks[0].text).toBe("page " + i);
      host.tasks[0].text = "server " + i;
      flush();
      one.go();
      expect(one.board.tasks[0].text).toBe("server " + i);
      later(i % 2);
    }
  });

  it("what it has saved before the first answer is not back after a reload without the server", () => {
    const host = server(), storage = shelf();
    let one = page(ahead, storage);
    later(1);
    one.write("page");
    later(5);
    host.tasks[0].text = "server";
    flush();
    later(1);
    one.connect(host);
    expect(one.board.tasks[0].text).toBe("server");
    one.close();
    one.leave();
    one = page(ahead, storage);
    expect(one.board.tasks[0].text).toBe("server");
  });

  it("a second tab that hears of it only through the first one has nothing to wait for any more", () => {
    const host = server(), storage = shelf(), one = page(ahead, storage);
    later(1);
    one.write("page");
    const two = page(ahead, storage);
    two.write("second tab");
    expect(two.link.waiting).toBeGreaterThan(0);
    const said = new Set<string>(), news = () => {
      // As a browser does it: each line that is written is an event in the other tabs, and they can write one in answer
      for (let key; (key = Array.from(storage, (_, i) => storage.key(i)!).find((line) => !said.has(line))); said.add(key))
        dispatchEvent(Object.defineProperty(new StorageEvent("storage", { key, newValue: storage.getItem(key) }), "storageArea", { value: storage }));
    };
    news();
    one.connect(host);
    expect(host.tasks[0].text).toBe("second tab");
    news();
    expect([two.board.tasks[0].text, two.link.waiting]).toEqual(["second tab", 0]);
  });
});

/** It asks, sleeps for two hours, and reads the answer then. That says nothing certain about its clock, so it asks once more */
it.each([[0], [10], [-60], [1500]])("a phone whose clock is %i minutes ahead does not take its sleep for a wrong clock", (ahead) => {
  const host = server(), one = page(ahead);
  one.connect(host, true).on.close();
  later(60);
  host.tasks[0].text = "server";
  flush();
  later(60);
  one.go();
  one.close();
  one.write("page");
  later(1);
  one.connect(host);
  expect([host.tasks[0].text, one.board.tasks[0].text]).toEqual(["page", "page"]);
});

it("a page that asks once more does not think that it has what was in the first answer", () => {
  const host = server(), one = page(0);
  one.connect(host);
  one.close();
  host.note = "new";
  flush();
  const end = one.connect(host, true);
  later(60);
  one.go();
  end.on.close();
  one.connect(host);
  expect(one.board.note).toBe("new");
});
