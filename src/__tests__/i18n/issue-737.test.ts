import { expect, it } from "vitest";
import { flush, store } from "../../index";
import { i18n } from "../../i18n";

it("a lazy bundle with a default key stays the bundle", async () => {
  const settings = store({ locale: "en" });
  const t = i18n(settings, {
    en: { hello: "Hello", default: { title: "Default EN" } },
    es: () => Promise.resolve({ hello: "Hola", default: { title: "Predeterminado ES" } }),
  });
  settings.locale = "es";
  t("hello");
  await new Promise((r) => setTimeout(r, 20));
  flush();
  expect(t("hello")).toBe("Hola");
});

it("a lazy bundle with default: null stays the bundle", async () => {
  const settings = store({ locale: "es" });
  const t = i18n(settings, {
    en: { hello: "Hello" },
    es: () => Promise.resolve({ hello: "Hola", default: null }),
  });
  t("hello");
  await new Promise((r) => setTimeout(r, 20));
  flush();
  expect(t("hello")).toBe("Hola");
});

it("unwraps a real module namespace", async () => {
  const settings = store({ locale: "es" });
  const t = i18n(settings, {
    en: { hello: "Hello" },
    es: () => Promise.resolve({ default: { hello: "Hola" }, [Symbol.toStringTag]: "Module" }),
  });
  t("hello");
  await new Promise((r) => setTimeout(r, 20));
  flush();
  expect(t("hello")).toBe("Hola");
});

it("keeps a named-only module namespace", async () => {
  const settings = store({ locale: "es" });
  const t = i18n(settings, {
    en: { hello: "Hello" },
    es: () => Promise.resolve({ hello: "Hola", [Symbol.toStringTag]: "Module" }),
  });
  t("hello");
  await new Promise((r) => setTimeout(r, 20));
  flush();
  expect(t("hello")).toBe("Hola");
});

it("unwraps a CommonJS interop object", async () => {
  const settings = store({ locale: "es" });
  const t = i18n(settings, {
    en: { hello: "Hello" },
    es: () => Promise.resolve({ default: { hello: "Hola" }, __esModule: true }),
  });
  t("hello");
  await new Promise((r) => setTimeout(r, 20));
  flush();
  expect(t("hello")).toBe("Hola");
});

it("unwraps a loader whose only key is default", async () => {
  const settings = store({ locale: "es" });
  const t = i18n(settings, {
    en: { hello: "Hello" },
    es: () => Promise.resolve({ default: { hello: "Hola" } }),
  });
  t("hello");
  await new Promise((r) => setTimeout(r, 20));
  flush();
  expect(t("hello")).toBe("Hola");
});

it("matches a language tag without regard to case", () => {
  const t = i18n(store({ locale: "pt-br" }), { en: { hello: "Hello" }, "pt-BR": { hello: "Olá" } });
  expect(t("hello")).toBe("Olá");
});



it("falls back to the language name when Intl rejects the tag", () => {
  const t = i18n(store({ locale: "en-INVALID!!!" }), { en: { hello: "Hello" } });
  expect(t("hello")).toBe("Hello");
  expect(t.number(1234.5)).toBe(new Intl.NumberFormat("en").format(1234.5));
  expect(t.currency(1, "USD")).toBe(new Intl.NumberFormat("en", { style: "currency", currency: "USD" }).format(1));
  expect(t.date(new Date("2026-12-31"))).toBe(new Intl.DateTimeFormat("en").format(new Date("2026-12-31")));
  expect(t.relativeTime(-1, "day")).toBe(new Intl.RelativeTimeFormat("en").format(-1, "day"));
  expect(t.list(["a", "b"])).toBe(new Intl.ListFormat("en").format(["a", "b"]));
});
