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

it("an exact language tag wins over another spelling of the same tag", () => {
  const languages = { en: { hello: "Hello" }, "pt-br": { hello: "lower" }, "pt-BR": { hello: "exact" } };
  expect(i18n(store({ locale: "pt-BR" }), languages)("hello")).toBe("exact");
  expect(i18n(store({ locale: "pt-br" }), languages)("hello")).toBe("lower");
  expect(i18n(store({ locale: "PT-br" }), languages)("hello")).toBe("lower");
});



it("asks Intl about a locale once, and again after the locale changes", () => {
  const settings = store({ locale: "en" });
  const t = i18n(settings, { en: { hello: "Hello" }, es: { hello: "Hola" } });
  const format = Intl.NumberFormat;
  let asked = 0;
  Intl.NumberFormat = function (...args: ConstructorParameters<typeof Intl.NumberFormat>) {
    asked++;
    return format(...args);
  } as typeof Intl.NumberFormat;
  try {
    t("hello");
    t("hello");
    t("hello");
    expect(asked).toBe(1);
    settings.locale = "es";
    t("hello");
    t("hello");
    expect(asked).toBe(2);
  } finally {
    Intl.NumberFormat = format;
  }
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
