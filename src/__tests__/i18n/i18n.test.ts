/**
 * `jods/i18n` behavior tests: interpolation, plurals, fallback, Intl helpers,
 * and reactive locale changes through an ordinary jods store.
 */
import { describe, it, expect } from "vitest";
import { store, onUpdate, flush } from "../../index";
import { JodsElement } from "../../element";
import { i18n, type I18nState } from "../../i18n";

const en = {
  hello: "Hello, {name}!",
  nested: { title: "Welcome" },
  cart: {
    items: {
      one: "{count} item",
      other: "{count} items",
    },
  },
  onlyEn: "English only",
};

const es = {
  hello: "¡Hola, {name}!",
  nested: { title: "Bienvenido" },
  cart: {
    items: {
      one: "{count} artículo",
      other: "{count} artículos",
    },
  },
};

function makeStore(locale = "en") {
  return store<I18nState>({
    locale,
    fallback: "en",
    messages: { en, es },
  });
}

describe("jods/i18n", () => {
  it("interpolates variables from the active locale", () => {
    const i18nStore = makeStore("en");
    const t = i18n(i18nStore);
    expect(t("hello", { name: "Ada" })).toBe("Hello, Ada!");
    expect(t("nested.title")).toBe("Welcome");
  });

  it("switches translations when locale changes on the store", () => {
    const i18nStore = makeStore("en");
    const t = i18n(i18nStore);
    expect(t("hello", { name: "Ada" })).toBe("Hello, Ada!");
    i18nStore.locale = "es";
    expect(t("hello", { name: "Ada" })).toBe("¡Hola, Ada!");
    expect(t("nested.title")).toBe("Bienvenido");
  });

  it("notifies subscribers when locale changes so UI can re-read t()", () => {
    const i18nStore = makeStore("en");
    const t = i18n(i18nStore);
    const seen: string[] = [];
    const stop = onUpdate(i18nStore, () => {
      seen.push(t("hello", { name: "Pip" }));
    });
    i18nStore.locale = "es";
    flush();
    expect(seen.at(-1)).toBe("¡Hola, Pip!");
    expect(seen).toContain("¡Hola, Pip!");
    stop();
  });

  it("falls back to fallback locale, then to the key", () => {
    const i18nStore = makeStore("es");
    const t = i18n(i18nStore);
    expect(t("onlyEn")).toBe("English only");
    expect(t("missing.key")).toBe("missing.key");
  });

  it("selects plural forms with Intl.PluralRules via count", () => {
    const i18nStore = makeStore("en");
    const t = i18n(i18nStore);
    expect(t("cart.items", { count: 1 })).toBe("1 item");
    expect(t("cart.items", { count: 3 })).toBe("3 items");
    i18nStore.locale = "es";
    expect(t("cart.items", { count: 1 })).toBe("1 artículo");
    expect(t("cart.items", { count: 3 })).toBe("3 artículos");
  });

  it("formats number, currency, date, relativeTime, and list with Intl", () => {
    const i18nStore = makeStore("en-US");
    const t = i18n(i18nStore);

    expect(t.number(1234.5)).toMatch(/1,234\.5/);
    expect(t.currency(19.99, "USD")).toMatch(/\$19\.99/);

    const stamped = t.date(new Date("2026-06-15T12:00:00Z"), {
      timeZone: "UTC",
      year: "numeric",
      month: "short",
      day: "numeric",
    });
    expect(stamped).toMatch(/2026/);

    expect(t.relativeTime(-1, "day")).toMatch(/yesterday|1 day ago/i);
    expect(t.list(["Ada", "Grace", "Edsger"])).toMatch(/Ada.*Grace.*Edsger/);

    i18nStore.locale = "de-DE";
    expect(t.number(1234.5)).toMatch(/1\.234/);
  });

  it("works with a plain object (no store) for static lookups", () => {
    const plain: I18nState = {
      locale: "en",
      messages: { en },
    };
    const t = i18n(plain);
    expect(t("hello", { name: "Grace" })).toBe("Hello, Grace!");
  });

  it("leaves unknown placeholders intact", () => {
    const i18nStore = makeStore("en");
    const t = i18n(i18nStore);
    expect(t("hello")).toBe("Hello, {name}!");
  });

  it("does not find messages or values on built-in prototypes", () => {
    const t = i18n(makeStore("en"));
    expect(t("constructor.name")).toBe("constructor.name");
    expect(t("nested.constructor.name")).toBe("nested.constructor.name");
    const plain = i18n({
      locale: "en",
      messages: { en: { say: "{toString}" } },
    });
    expect(plain("say", {})).toBe("{toString}");
  });

  it("re-renders a component when its locale is loaded later", async () => {
    const s = makeStore("fr");
    const t = i18n(s);
    class Hello extends JodsElement {
      render() {
        this.textContent = t("hello", { name: "Ada" });
      }
    }
    Hello.define("i18n-late-locale");
    const el = new Hello();
    document.body.append(el);
    flush();
    expect(el.textContent).toBe("Hello, Ada!");
    s.messages.fr = { hello: "Bonjour, {name} !" };
    await new Promise((r) => setTimeout(r));
    expect(el.textContent).toBe("Bonjour, Ada !");
    el.remove();
  });

  it("accepts newly loaded locale JSON into messages", () => {
    const i18nStore = makeStore("en");
    const t = i18n(i18nStore);
    const fr = { hello: "Bonjour, {name}!" };
    i18nStore.messages.fr = fr;
    i18nStore.locale = "fr";
    expect(t("hello", { name: "Ada" })).toBe("Bonjour, Ada!");
  });

  it("starts with only the fallback locale and lazy-loads another reactively", async () => {
    const i18nStore = store<I18nState>({
      locale: "en",
      fallback: "en",
      messages: { en },
    });
    const t = i18n(i18nStore);
    const seen: string[] = [];
    const stop = onUpdate(i18nStore, () => {
      seen.push(t("hello", { name: "Ada" }));
    });

    expect(t("hello", { name: "Ada" })).toBe("Hello, Ada!");
    expect(Object.keys(i18nStore.messages)).toEqual(["en"]);

    // Simulate dynamic import("./locales/es.json") resolving later.
    const mod = await Promise.resolve({ default: es });
    i18nStore.messages.es = mod.default;
    i18nStore.locale = "es";

    flush();
    expect(t("hello", { name: "Ada" })).toBe("¡Hola, Ada!");
    expect(t("onlyEn")).toBe("English only"); // fallback while es lacks the key
    expect(seen.at(-1)).toBe("¡Hola, Ada!");
    stop();
  });

  it("exports only i18n at runtime (types are erased)", async () => {
    const src = await import("../../i18n");
    expect(typeof src.i18n).toBe("function");
    expect(Object.keys(src)).toEqual(["i18n"]);
  });
});
