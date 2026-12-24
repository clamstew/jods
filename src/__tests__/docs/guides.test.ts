import { expect, it, vi } from "vitest";
import { computed, diff, json, onUpdate, store } from "../../index";
import { batch } from "../../batch";

// The examples in docs/docs/guides/state-update-flow.md and complex-state-patterns.md.
it("only readers are told, and batch() makes one call", () => {
  const log = vi.fn();
  const user: any = store({ first: "Pip", last: "Hazel", clicks: 0 });
  user.full = computed(() => `${user.first} ${user.last}`);
  onUpdate(user, () => log(user.full));
  user.first = "Ash";
  user.clicks++;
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
