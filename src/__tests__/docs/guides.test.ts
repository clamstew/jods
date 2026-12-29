import { readFileSync } from "node:fs";
import { expect, it, vi } from "vitest";
import { computed, json, onUpdate, store, flush } from "../../index";
import { diff } from "../../diff";
import { batch } from "../../batch";

// The examples in docs/docs/guides/state-update-flow.md and complex-state-patterns.md.
it("only readers are told, and batch() makes one call", () => {
  const log = vi.fn();
  const user: any = store({ first: "Pip", last: "Hazel", clicks: 0 });
  user.full = computed(() => `${user.first} ${user.last}`);
  onUpdate(user, () => log(user.full));
  user.first = "Ash";
  user.clicks++;
  flush();
  batch(user, () => {
    user.first = "Pip";
    user.last = "Oak";
  });
  expect(log.mock.calls.flat()).toEqual(["Pip Hazel", "Ash Hazel", "Pip Oak"]);
});

it("computed values wait until they are read", () => {
  const s: any = store({ n: 1 });
  const run = vi.fn(() => s.n * 2);
  s.double = computed(run);
  void s.double;
  run.mockClear();
  s.n = 2;
  s.n = 3;
  expect(run).not.toHaveBeenCalled();
  expect([s.double, s.double]).toEqual([6, 6]);
  expect(run).toHaveBeenCalledTimes(1);
});

it("cart, cross-store computed and form examples", () => {
  const cart: any = store({ items: [{ id: 1, price: 2, quantity: 3 }], taxRate: 0.5 });
  cart.subtotal = computed(() =>
    cart.items.reduce((sum: number, i: any) => sum + i.price * i.quantity, 0)
  );
  cart.total = computed(() => cart.subtotal * (1 + cart.taxRate));
  const user = store({ signedIn: false });
  const canCheckOut = computed(() => user.signedIn && cart.items.length > 0);
  expect([cart.total, canCheckOut()]).toEqual([9, false]);
  cart.items.find((i: any) => i.id === 1).quantity++;
  user.signedIn = true;
  expect([cart.total, canCheckOut()]).toEqual([12, true]);

  const form: any = store({ email: "", password: "", sent: false });
  form.errors = computed(() => ({
    email: form.email.includes("@") ? "" : "Enter an email address",
    password: form.password.length < 8 ? "Use at least 8 characters" : "",
  }));
  form.valid = computed(() => !form.errors.email && !form.errors.password);
  expect(form.valid).toBe(false);
  form.email = "a@b";
  form.password = "12345678";
  expect(form.valid).toBe(true);
});

it("json() and diff() stop at an object that contains itself", () => {
  const s: any = store({ me: null, n: 0 });
  const me: any = { name: "Alice" };
  me.self = me;
  s.me = me;
  const before = json(s);
  s.n = 1;
  expect(diff(before, json(s))).toHaveProperty("n");
});

it("the load example loads again for a new id and ignores the older answer", async () => {
  const text = readFileSync("docs/docs/guides/complex-state-patterns.md", "utf8");
  const code = [...text.matchAll(/```js\n([\s\S]*?)```/g)].map((m) => m[1]).find((c) => c.includes("loadUser"))!;
  const answers: Record<string, (user: unknown) => void> = {};
  // This fetch ignores the signal, so the older answer really arrives late
  const fetch = (url: string) =>
    new Promise((done) => (answers[url] = (user) => done({ ok: true, json: async () => user })));
  const page = new Function(
    "store",
    "onUpdate",
    "fetch",
    `${code.replace(/^import .*$/gm, "").replaceAll("export ", "")}\nreturn page;`
  )(store, onUpdate, fetch);
  page.userId = 2;
  flush();
  answers["/api/users/2"]({ name: "Bob" });
  flush();
  await vi.waitFor(() => expect(page.loading).toBe(false));
  answers["/api/users/1"]({ name: "Alice" });
  flush();
  await new Promise((r) => setTimeout(r, 10));
  expect([page.user.name, page.loading, page.error]).toEqual(["Bob", false, ""]);
});

it("plain values are copies, and sets need a new one", () => {
  const app: any = store({ count: 0, user: { name: "Pip" }, tags: new Set(["a"]) });
  const { count, user } = app;
  const runs = vi.fn(() => void app.tags);
  onUpdate(app, runs);
  runs.mockClear();
  app.count++;
  app.user.name = "Ash";
  flush();
  expect([count, user.name]).toEqual([0, "Ash"]);
  app.tags.add("b");
  flush();
  expect(runs).not.toHaveBeenCalled();
  app.tags = new Set([...app.tags, "c"]);
  flush();
  expect(runs).toHaveBeenCalledTimes(1);
});

it("one view for each page, also for an address that nobody knows", () => {
  const text = readFileSync("docs/docs/guides/complex-state-patterns.md", "utf8");
  const code = [...text.matchAll(/```js\n([\s\S]*?)```/g)].map((m) => m[1]).find((c) => c.includes("homePage"))!;
  const html = (_: TemplateStringsArray, value: unknown) => value;
  const show = (page: string) =>
    new Function("nav", "html", "homePage", "cartPage", "ordersPage", code.replace("html`", "return html`"))(
      { page }, html, () => "home", () => "cart", () => "orders"
    );
  expect(["", "#cart", "#orders", "#nothing"].map(show)).toEqual(["home", "cart", "orders", "home"]);
});
