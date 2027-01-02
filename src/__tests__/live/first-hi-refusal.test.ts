// Before the first server hi, a later same-tab write must not drop the earlier one if the later one is refused.
import { afterEach, describe, expect, it } from "vitest";
import { flush, json, store } from "../../index";
import { persist, sync } from "../../live";
import { serve } from "../../live/server";

afterEach(() => {
  localStorage.clear();
});

const settle = async () => {
  for (let i = 0; i < 10; i++) {
    flush();
    await new Promise((r) => setTimeout(r, 15));
  }
};

const pair = (hold: { server: boolean; held: (() => void)[] }) => {
  const aL: any = { message: [], open: [], close: [] }, bL: any = { message: [], open: [], close: [] };
  const client: any = {
    readyState: 1,
    send(data: string) {
      const deliver = () => bL.message.forEach((f: any) => f({ data }));
      queueMicrotask(deliver);
    },
    close() { client.readyState = 3; },
    addEventListener(t: string, f: any) { (aL[t] ||= []).push(f); },
    removeEventListener(t: string, f: any) { aL[t] = (aL[t] || []).filter((x: any) => x !== f); },
  };
  const serverSock: any = {
    readyState: 1,
    send(data: string) {
      const deliver = () => aL.message.forEach((f: any) => f({ data }));
      if (hold.server) hold.held.push(deliver);
      else queueMicrotask(deliver);
    },
    close() { serverSock.readyState = 3; },
    addEventListener(t: string, f: any) { (bL[t] ||= []).push(f); },
    removeEventListener(t: string, f: any) { bL[t] = (bL[t] || []).filter((x: any) => x !== f); },
  };
  return { client, serverSock };
};

describe("jods/live refusal before the first hi", () => {
  it("keeps k1=1 when k1=2 is refused before the tab hears the server", async () => {
    const hold = { server: true, held: [] as (() => void)[] };
    const serverStore: any = store({ k1: 0 });
    const opts = { canWrite: (path: any[], value: any) => !(path[0] === "k1" && value === 2) };

    const tab: any = store({ k1: 0 });
    const storage = localStorage;
    const stopPersist = persist(tab, "first-hi", storage);
    const stopSync = sync(tab, () => {
      const { client, serverSock } = pair(hold);
      serve(serverStore, serverSock, opts);
      return client;
    });
    await settle();

    tab.k1 = 1;
    flush();
    tab.k1 = 2;
    flush();
    expect(tab.k1).toBe(2);

    hold.server = false;
    while (hold.held.length) hold.held.shift()!();
    await settle();

    try {
      expect(json(tab)).toEqual({ k1: 1 });
      expect(json(serverStore)).toEqual({ k1: 1 });
      const again: any = store({ k1: 0 });
      const end = persist(again, "first-hi", storage);
      expect(json(again)).toEqual({ k1: 1 });
      end();
    } finally {
      stopSync();
      stopPersist();
    }
  });
});
