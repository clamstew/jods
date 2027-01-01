// i18n(settings, languages): only the language is in the store
import { act, render as mount } from "@testing-library/react";
import React from "react";
import { expect, it, vi } from "vitest";
import { flush, onUpdate, store } from "../../index";
import { define } from "../../element";
import { html } from "../../html";
import { i18n } from "../../i18n";
import { history } from "../../history";
import { json } from "../../index";
import { useJods } from "../../frameworks/react";

const en = { hello: "Hello {name}", only: "Only English", cart: { one: "{count} item", other: "{count} items" } };
const es = { hello: "Hola {name}", cart: { one: "{count} artículo", other: "{count} artículos" } };
const later = <T,>(value: T): { load: () => Promise<T>; come: () => Promise<void>; asked: () => number } => {
  let done!: (value: T) => void, asked = 0;
  const wait = new Promise<T>((yes) => (done = yes));
  return { load: () => (asked++, wait), come: async () => {
    done(value);
    await wait;
  }, asked: () => asked };
};
let tags = 0;

it("shows the language of the store, and the first one where a text is missing", () => {
  const settings = store({ locale: "en" }), t = i18n(settings, { en, es });
  expect([t("hello", { name: "Ada" }), t("cart", { count: 1 })]).toEqual(["Hello Ada", "1 item"]);
  settings.locale = "es";
  expect([t("hello", { name: "Ada" }), t("cart", { count: 2 }), t("only")]).toEqual(["Hola Ada", "2 artículos", "Only English"]);
  expect(json(settings)).toEqual({ locale: "es" });
});

it("takes the nearest language: es for es-MX, and the first one for one that is not there", () => {
  const settings = store({ locale: "es-MX" }), t = i18n(settings, { en, es, "zh-Hant": { hello: "你好" } });
  expect([t("hello", { name: "A" }), t.number(1234567.5)]).toEqual(["Hola A", new Intl.NumberFormat("es-MX").format(1234567.5)]);
  settings.locale = "zh-Hant-TW";
  expect(t("hello")).toBe("你好");
  settings.locale = "fil"; // not Finnish
  expect([i18n(settings, { en, fi: { hello: "Hei" } })("hello", { name: "A" }), t.number(1234.5)]).toEqual(["Hello A", "1,234.5"]);
});

it("loads a language when somebody asks for it, shows the old one until then, and draws once", async () => {
  const settings = store({ locale: "en" }), spanish = later({ default: es, [Symbol.toStringTag]: "Module" }), t = i18n(settings, { en, es: spanish.load });
  const shown: string[] = [];
  const tag = `x-language-${++tags}`;
  define(tag, () => {
    shown.push(t("hello", { name: "Ada" }));
    return html`<p>${shown.at(-1)}</p>`;
  });
  const el = document.body.appendChild(document.createElement(tag));
  flush();
  expect(spanish.asked()).toBe(0);
  settings.locale = "es";
  flush();
  expect([el.textContent, t.number(1234.5)]).toEqual(["Hello Ada", "1,234.5"]); // a page in two languages would be odd
  await spanish.come();
  flush();
  expect([el.textContent, shown, spanish.asked()]).toEqual(["Hola Ada", ["Hello Ada", "Hello Ada", "Hola Ada"], 1]);
  settings.locale = "en";
  flush();
  settings.locale = "es";
  flush();
  expect([el.textContent, spanish.asked()]).toEqual(["Hola Ada", 1]);
  el.remove();
});

it("the one that was asked for last is shown, whichever comes first", async () => {
  const a = later(es), b = later({ hello: "Salut {name}" }), settings = store({ locale: "en" }), t = i18n(settings, { en, es: a.load, fr: b.load });
  settings.locale = "es";
  t("hello");
  settings.locale = "fr";
  t("hello");
  await b.come();
  expect(t("hello", { name: "A" })).toBe("Salut A");
  await a.come();
  expect(t("hello", { name: "A" })).toBe("Salut A");
});

it("when the texts arrive, nothing is a change: no undo step, and what is saved stays the same", async () => {
  const spanish = later(es), settings = store({ locale: "en", size: 1 }), past = history(settings), t = i18n(settings, { en, es: spanish.load });
  let heard = 0;
  onUpdate(settings, () => (heard++, t("hello")));
  settings.locale = "es";
  flush();
  const before = heard, saved = JSON.stringify(json(settings));
  await spanish.come();
  flush();
  expect([heard, JSON.stringify(json(settings))]).toEqual([before + 1, saved]);
  past.undo();
  expect([settings.locale, past.canUndo]).toEqual(["en", false]);
});

it("after a language could not be loaded, the next change tries again", async () => {
  const fail = vi.fn().mockRejectedValueOnce(Error("offline")).mockResolvedValue(es), settings = store({ locale: "en" }), t = i18n(settings, { en, es: fail });
  const said = vi.spyOn(console, "error").mockImplementation(() => {});
  settings.locale = "es";
  expect(t("hello", { name: "A" })).toBe("Hello A");
  await new Promise((done) => setTimeout(done));
  expect(said.mock.calls.flat().map(String)).toEqual(["Error: offline"]);
  said.mockRestore();
  t("hello");
  await new Promise((done) => setTimeout(done));
  expect([t("hello", { name: "A" }), fail.mock.calls.length]).toEqual(["Hola A", 2]);
});

it("React draws when the language comes", async () => {
  const spanish = later(es), settings = store({ locale: "en" }), t = i18n(settings, { en, es: spanish.load });
  const Hello = (): any => (useJods(settings), <p>{t("hello", { name: "Ada" })}</p>);
  const { container } = mount(<Hello />);
  await act(async () => void (settings.locale = "es"));
  expect(container.textContent).toBe("Hello Ada");
  await act(() => spanish.come());
  expect(container.textContent).toBe("Hola Ada");
});

it("a key with a typing mistake is a type error", () => {
  const t = i18n(store({ locale: "en" }), { en: { ...en, page: { title: "Title" } }, es: async () => es });
  expect(t("page.title")).toBe("Title");
  // @ts-expect-error there is no such text
  expect(t("page.titel")).toBe("page.titel");
});

it("keys still type-check when every language is a lazy loader", () => {
  const typed = (): void => {
    const t = i18n(store({ locale: "en" }), {
      en: async () => ({ ...en, page: { title: "Title" } }),
      es: async () => es,
    });
    t("hello");
    t("page.title");
    // @ts-expect-error there is no such text
    t("page.titel");
  };
  const loose = (): void => {
    const t = i18n(store({ locale: "en" }), {
      en: () => Promise.resolve(null as any),
      es: () => Promise.resolve(null as any),
    });
    t("hello");
  };
  expect([typeof typed, typeof loose]).toEqual(["function", "function"]);
});
