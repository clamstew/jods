import { afterEach, describe, expect, it, vi } from "vitest";
// jsdom has no BroadcastChannel, so this is the real one of Node
import { BroadcastChannel as NodeChannel } from "node:worker_threads";
import { store } from "../../index";
import { sync, syncWithBroadcastChannel } from "../../sync";

const open: { close(): void }[] = [];
const channel = (name: string): BroadcastChannel => {
  const made = new NodeChannel(name) as unknown as BroadcastChannel;
  open.push(made);
  return made;
};
afterEach(() => {
  open.splice(0).forEach((made) => made.close());
  vi.unstubAllGlobals();
});

describe("sync() with a BroadcastChannel (#450)", () => {
  it("sends and receives", async () => {
    const one = store({ items: ["a"], title: "" });
    const two = store({ items: ["a"], title: "" });
    const errors: Error[] = [];
    const options = { throttleMs: 0, onError: (e: Error) => void errors.push(e) };
    const stops = [
      sync(channel("bare"), one, options),
      sync(channel("bare"), two, options),
    ];
    one.items.push("b");
    await vi.waitFor(() => expect(two.items).toEqual(["a", "b"]));
    two.title = "Milk";
    await vi.waitFor(() => expect(one.title).toBe("Milk"));
    expect(errors).toEqual([]);

    stops[1]();
    one.title = "Bread";
    one.title = "Eggs";
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(two.title).toBe("Milk");
    stops[0]();
  });

  it("talks to syncWithBroadcastChannel(), which closes its channel", async () => {
    const made: BroadcastChannel[] = [];
    vi.stubGlobal(
      "BroadcastChannel",
      function (name: string) {
        made.push(channel(name));
        vi.spyOn(made[0], "close");
        return made[0];
      }
    );
    const one = store({ n: 0 });
    const two = store({ n: 0 });
    const stop = syncWithBroadcastChannel(one, "both", { throttleMs: 0 });
    const stopTwo = sync(channel("both"), two, { throttleMs: 0 });
    one.n = 1;
    await vi.waitFor(() => expect(two.n).toBe(1));
    two.n = 2;
    await vi.waitFor(() => expect(one.n).toBe(2));
    stop();
    stopTwo();
    expect(made[0].close).toHaveBeenCalledTimes(1);
  });

  it("uses send() when there is one", () => {
    const socket = { send: vi.fn(), postMessage: vi.fn(), onmessage: null };
    const s = store({ n: 0 });
    const stop = sync(socket, s, { throttleMs: 0 });
    s.n = 1;
    expect(socket.send).toHaveBeenCalledTimes(1);
    expect(socket.postMessage).not.toHaveBeenCalled();
    stop();
  });

  it("type-checks", () => {
    const use = (tabs: BroadcastChannel) => sync(tabs, store({ n: 0 }));
    expect(use).toBeTypeOf("function");
  });
});
