// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { action, ask, AskError } from "../../ask";
import { flush, onUpdate, store } from "../../index";

type Call = { url: string; init: any; answer(body: unknown, status?: number): Promise<void>; fail(): Promise<void> };
let calls: Call[];
const settle = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};
beforeEach(() => {
  vi.useFakeTimers();
  calls = [];
  vi.stubGlobal("fetch", (url: string, init: any) =>
    new Promise((done, stop) => {
      init.signal.addEventListener("abort", () => stop(init.signal.reason ?? new Error("aborted")));
      calls.push({
        url,
        init,
        answer: (body, status = 200) => (done(new Response(body === undefined ? "" : typeof body === "string" ? body : JSON.stringify(body), { status })), settle()),
        fail: () => (stop(new TypeError("offline")), settle()),
      });
    })
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test("asks at once, and again when something changes that it has read", async () => {
  const search = store({ text: "a", other: 0 });
  const found = ask((get) => get<string[]>(`/find/${search.text}`));
  expect([found.busy, found.value, calls.length]).toEqual([true, undefined, 1]);
  await calls[0].answer(["A"]);
  expect([found.busy, found.value]).toEqual([false, ["A"]]);
  search.other++;
  await settle();
  expect(calls.length).toBe(1);
  search.text = "b";
  await settle();
  expect([calls[1].url, found.busy, found.value]).toEqual(["/find/b", true, ["A"]]);
  await calls[1].answer(["B"]);
  expect([found.busy, found.value]).toEqual([false, ["B"]]);
});

test("an older answer never replaces a newer one, also without get()", async () => {
  const search = store({ n: 1 }), done: ((x: number) => void)[] = [];
  const found = ask(() => (void search.n, new Promise<number>((f) => done.push(f))));
  search.n = 2;
  await settle();
  done[1](2);
  await settle();
  done[0](1);
  await settle();
  expect([found.busy, found.value]).toEqual([false, 2]);
});

test("wait() waits for the last key, and not for again()", async () => {
  const search = store({ text: "" });
  const found = ask(async (get) => {
    const text = search.text;
    if (!text) return [];
    await get.wait(300);
    return get<string[]>(`/find/${text}`);
  });
  await settle();
  expect([found.busy, found.value]).toEqual([false, []]);
  for (const text of ["t", "te", "tea"]) {
    search.text = text;
    await settle();
    await vi.advanceTimersByTimeAsync(200);
  }
  expect([calls.length, found.busy]).toEqual([0, true]);
  await vi.advanceTimersByTimeAsync(100);
  expect(calls.map((c) => c.url)).toEqual(["/find/tea"]);
  await calls[0].fail();
  expect([found.busy, (found.error as AskError).status]).toEqual([false, 0]);
  found.again();
  await settle();
  expect([calls.length, found.busy, found.error]).toEqual([2, true, undefined]);
});

test("every asks again after each answer, says nothing of it, and keeps the value when it fails", async () => {
  const stock = ask((get) => get<number>("/stock"), { every: 5000 });
  await calls[0].answer(7);
  await vi.advanceTimersByTimeAsync(5000);
  expect([calls.length, stock.busy, stock.value]).toEqual([2, false, 7]);
  await calls[1].answer({ error: "no" }, 500);
  expect([stock.value, (stock.error as AskError).status, (stock.error as AskError).data]).toEqual([7, 500, { error: "no" }]);
  await vi.advanceTimersByTimeAsync(5000);
  expect([calls.length, !!stock.error]).toEqual([3, true]);
  await calls[2].answer(8);
  expect([stock.value, stock.error]).toEqual([8, undefined]);
  stock.stop();
  await vi.advanceTimersByTimeAsync(20000);
  expect(calls.length).toBe(3);
});

test("a mistake in the code is in the console, a failed request is not", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const bad = ask((get) => get("/x"));
  await calls[0].answer("<html>", 502);
  expect([(bad.error as AskError).status, (bad.error as AskError).data, log.mock.calls.length]).toEqual([502, "<html>", 0]);
  const wrong = ask(async () => (undefined as any).x);
  await settle();
  expect([wrong.error instanceof TypeError, log.mock.calls.length]).toEqual([true, 1]);
  const text = ask((get) => get("/y"));
  await calls[1].answer("hello");
  expect([(text.error as AskError).status, text.value]).toEqual([200, undefined]);
});

test("an action says how it goes, and can be tried again", async () => {
  const form = store({ email: "a@b.c", number: "" });
  const send = action(async (post, note: string) => {
    form.number = (await post<{ number: string }>("/orders", { json: { email: form.email, note } })).number;
  });
  const first = send("x");
  await settle();
  expect([calls.length, send.busy, calls[0].init.method, calls[0].init.body, calls[0].init.headers.get("content-type")]).toEqual([1, true, "POST", '{"email":"a@b.c","note":"x"}', "application/json"]);
  await calls[0].answer({ error: "Sold out" }, 409);
  expect([await first, send.busy, (send.error as AskError).data.error, form.number]).toEqual([false, false, "Sold out", ""]);
  const again = send("x");
  await settle();
  expect([send.busy, send.error]).toEqual([true, undefined]);
  await calls[1].answer({ number: "7" });
  expect([await again, send.busy, form.number]).toEqual([true, false, "7"]);
  flush();
});

test("no call of an action is lost, and it is a POST without a body too", async () => {
  const remove = action((post, id: number) => post(`/remove/${id}`));
  const both = [remove(1), remove(2)];
  await settle();
  expect(calls.map((c) => [c.url, c.init.method])).toEqual([["/remove/1", "POST"], ["/remove/2", "POST"]]);
  await calls[1].answer(undefined);
  expect(remove.busy).toBe(true);
  await calls[0].answer(undefined, 500);
  expect([await Promise.all(both), remove.busy, !!remove.error]).toEqual([[false, true], false, true]);
});

test("when a new question fails, the answer to the old one is gone", async () => {
  const page = store({ user: 1 });
  const user = ask((get) => get<{ id: number }>(`/user/${page.user}`));
  await calls[0].answer({ id: 1 });
  user.again();
  await settle();
  await calls[1].answer("", 500);
  expect([user.value?.id, !!user.error]).toEqual([1, true]);
  page.user = 2;
  await settle();
  await calls[2].answer("", 404);
  expect([user.value, (user.error as AskError).status, user.busy]).toEqual([undefined, 404, false]);
});

test("it can go on from its last answer, and does not ask again because of its own", async () => {
  const page = store({ n: 1 });
  const all = ask<number[]>(async (get, last = []) => [...last, await get<number>(`/page/${page.n}`)]);
  await calls[0].answer(1);
  await settle();
  page.n = 2;
  await settle();
  await calls[1].answer(2);
  await settle();
  expect([all.value, calls.length]).toEqual([[1, 2], 2]);

  const app: { more?: { readonly value: number[] | undefined } } = {};
  app.more = ask(async (get) => [...(app.more?.value ?? []), await get<number>(`/more/${page.n}`)]);
  await calls[2].answer(1);
  await settle();
  page.n = 3;
  await settle();
  await calls.find((c) => c.url === "/more/3")!.answer(2);
  await settle();
  expect([app.more.value, calls.filter((c) => c.url.startsWith("/more")).length]).toEqual([[1, 2], 2]);
});

test("every goes on when an answer never comes, and the same answer again is no news", async () => {
  let drawn = 0;
  const stock = ask((get) => get<{ n: number }>("/stock"), { every: 5000 });
  onUpdate({}, () => void (stock.value?.n, drawn++));
  await calls[0].answer({ n: 1 });
  const was = drawn;
  await vi.advanceTimersByTimeAsync(5000);
  await calls[1].answer({ n: 1 });
  expect(drawn).toBe(was);
  await vi.advanceTimersByTimeAsync(5000);
  await vi.advanceTimersByTimeAsync(30_000);
  expect([(stock.error as AskError).status, stock.value]).toEqual([0, { n: 1 }]);
  await vi.advanceTimersByTimeAsync(5000);
  expect(calls.length).toBe(4);
  stock.stop();
  expect(stock.busy).toBe(false);
});

test("it says so when each drawing makes a new one, and not when a list of new components does", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const page = store({ n: 1 });
  onUpdate(store({ list: 0 }), () => {
    for (let i = 0; i < 50; i++) ask(async () => 1);
  });
  expect(log.mock.calls.length).toBe(0);
  onUpdate(page, () => {
    void page.n;
    ask(async () => 1);
  });
  for (let i = 0; i < 30; i++) {
    page.n++;
    flush();
  }
  expect(log.mock.calls.length).toBe(1);
});
