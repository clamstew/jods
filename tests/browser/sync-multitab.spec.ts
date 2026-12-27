import { expect, test, waitReady } from "./helpers";

async function openTab(
  context: import("@playwright/test").BrowserContext,
  channel: string,
  key: string
) {
  const page = await context.newPage();
  await page.goto(
    `/tests/browser/fixtures/sync-tab.html?channel=${encodeURIComponent(channel)}&key=${encodeURIComponent(key)}`
  );
  await waitReady(page, "__tab");
  return page;
}

test.describe("sync multitab + persist/local (Chromium + dist/)", () => {
  test("two pages sync over BroadcastChannel", async ({ context }) => {
    const channel = `ch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const key = `k-${channel}`;
    const a = await openTab(context, channel, key);
    const b = await openTab(context, channel, key);

    await a.evaluate(() => {
      (window as unknown as { __tab: { setN: (n: number) => void } }).__tab.setN(
        7
      );
    });

    await expect
      .poll(async () =>
        b.evaluate(
          () =>
            (window as unknown as { __tab: { state: { n: number } } }).__tab
              .state.n
        )
      )
      .toBe(7);

    await b.evaluate(() => {
      (window as unknown as { __tab: { setN: (n: number) => void } }).__tab.setN(
        11
      );
    });

    await expect
      .poll(async () =>
        a.evaluate(
          () =>
            (window as unknown as { __tab: { state: { n: number } } }).__tab
              .state.n
        )
      )
      .toBe(11);

    await a.close();
    await b.close();
  });

  test("persist/local coexists with sync: last write kept, reload reads it", async ({
    context,
  }) => {
    const channel = `ch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const key = `k-${channel}`;
    const a = await openTab(context, channel, key);
    const b = await openTab(context, channel, key);

    await a.evaluate(() => {
      const tab = (
        window as unknown as {
          __tab: { setNote: (v: string) => void; setN: (n: number) => void };
        }
      ).__tab;
      tab.setNote("from-a");
      tab.setN(3);
    });

    await expect
      .poll(async () =>
        b.evaluate(() => {
          const s = (
            window as unknown as {
              __tab: { state: { n: number; note: string } };
            }
          ).__tab.state;
          return `${s.n}:${s.note}`;
        })
      )
      .toBe("3:from-a");

    await b.evaluate(() => {
      (
        window as unknown as { __tab: { setNote: (v: string) => void } }
      ).__tab.setNote("from-b-last");
    });

    await expect
      .poll(async () =>
        a.evaluate(
          () =>
            (
              window as unknown as { __tab: { state: { note: string } } }
            ).__tab.state.note
        )
      )
      .toBe("from-b-last");

    // Wait until the last write has reached localStorage in both tabs.
    for (const tab of [a, b]) {
      await expect
        .poll(() =>
          tab.evaluate((k) => {
            const stored = localStorage.getItem(k);
            return stored ? JSON.parse(stored) : null;
          }, key)
        )
        .toMatchObject({ n: 3, note: "from-b-last" });
    }

    // No ping-pong: values stay put.
    const stable = await Promise.all([
      a.evaluate(
        () =>
          (
            window as unknown as {
              __tab: { state: { n: number; note: string } };
            }
          ).__tab.state
      ),
      b.evaluate(
        () =>
          (
            window as unknown as {
              __tab: { state: { n: number; note: string } };
            }
          ).__tab.state
      ),
    ]);
    expect(stable[0]).toEqual({ n: 3, note: "from-b-last" });
    expect(stable[1]).toEqual({ n: 3, note: "from-b-last" });

    await a.close();
    await b.close();

    // Fresh page: persist/local loads the last write from localStorage.
    const c = await openTab(context, channel, key);
    await expect
      .poll(async () =>
        c.evaluate(() => {
          const s = (
            window as unknown as {
              __tab: { state: { n: number; note: string } };
            }
          ).__tab.state;
          return `${s.n}:${s.note}`;
        })
      )
      .toBe("3:from-b-last");

    const stored = await c.evaluate((k) => localStorage.getItem(k), key);
    expect(stored).toBeTruthy();
    expect(stored!).toContain("from-b-last");

    await c.close();
  });
});
