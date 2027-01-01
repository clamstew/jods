// i18n(settings, languages), together with computed(), getters, persist(), and with a language that comes late
import { expect, it, vi } from "vitest";
import { computed, flush, json, onUpdate, store } from "../../index";
import { define } from "../../element";
import { html } from "../../html";
import { i18n } from "../../i18n";
import { persist } from "../../persist";
const en = { hello: "Hello {name}", bye: "Bye" }, es = { hello: "Hola {name}", bye: "Adiós" };
const wait = () => new Promise((d) => setTimeout(d, 5));
const show = (tag: string, fn: any) => { define(tag, fn); const el = document.body.appendChild(document.createElement(tag)); flush(); return el; };

it("computed() in a store", async () => {
  const settings = store({ locale: "en" }), t = i18n(settings, { en, es: async () => es });
  const s: any = store({ name: "Ada", title: computed(() => t("hello", { name: s.name })) });
  const el = show("p-computed", () => html`<p>${s.title}</p>`);
  const heard: string[] = []; onUpdate(s, () => heard.push(json(s).title as string));
  settings.locale = "es"; flush(); await wait(); flush();
  expect([el.textContent, s.title, json(s).title, heard]).toEqual(["Hola Ada", "Hola Ada", "Hola Ada", ["Hello Ada", "Hola Ada"]]);
});
it("a getter in a store", async () => {
  const settings = store({ locale: "en" }), t = i18n(settings, { en, es: async () => es });
  const s: any = store({ get title() { return t("bye"); } });
  const el = show("p-getter", () => html`<p>${s.title}</p>`);
  settings.locale = "es"; flush(); await wait(); flush();
  expect([el.textContent, s.title]).toEqual(["Adiós", "Adiós"]);
});
it("starts in a language that is loaded later, and every component follows", async () => {
  let asked = 0;
  const settings = store({ locale: "es-MX" }), t = i18n(settings, { en, es: async () => (asked++, { default: es }) });
  const el = show("p-many", () => html`${[1, 2, 3].map((n) => html`<b>${t("hello", { name: n })}</b>`)}<p>${t("bye")}</p>`);
  expect(el.textContent).toBe("Hello 1Hello 2Hello 3Bye");
  await wait(); flush();
  expect([el.textContent, asked]).toEqual(["Hola 1Hola 2Hola 3Adiós", 1]);
});
it("persist() keeps the language, and only that; a saved one is loaded at the start", async () => {
  localStorage.clear(); localStorage.setItem("set", JSON.stringify({ locale: "es" }));
  const settings = store({ locale: "en" }), t = i18n(settings, { en, es: async () => es }); persist(settings, "set");
  const el = show("p-saved", () => html`<p>${t("bye")}</p>`);
  await wait(); flush(); expect([el.textContent, settings.locale]).toEqual(["Adiós", "es"]);
  settings.locale = "en"; flush(); await wait();
  expect([el.textContent, localStorage.getItem("set")!.includes("Adi"), localStorage.getItem("set")!.includes('"en"')]).toEqual(["Bye", false, true]);
});
it("two translators on one store, and a store inside of a store", async () => {
  const settings = store({ locale: "en", ui: { locale: "en" } }), a = i18n(settings, { en, es: async () => es }), b = i18n(settings.ui, { en, es: async () => es });
  const el = show("p-two", () => html`<p>${a("bye")} ${b("bye")}</p>`);
  settings.ui.locale = "es"; flush(); await wait(); flush(); expect(el.textContent).toBe("Bye Adiós");
  settings.locale = "es"; flush(); await wait(); flush(); expect(el.textContent).toBe("Adiós Adiós");
});
it("a plain object, no store", async () => {
  const settings = { locale: "es" }, t = i18n(settings, { en, es: async () => es });
  expect(t("bye")).toBe("Bye"); await wait(); expect(t("bye")).toBe("Adiós");
});
const gate = (texts: any) => { let yes: any, no: any; const p = new Promise((a, b) => { yes = a; no = b; }); return { load: () => p as Promise<any>, ok: () => (yes(texts), wait()), no: () => (no(Error("offline")), wait()) }; };
it("until the next language is there, dates and numbers keep their region too, also if it cannot be loaded", async () => {
  const settings = store({ locale: "en-GB" }), g = gate(es), t = i18n(settings, { en, es: g.load }), day = new Date(2026, 11, 31);
  const el = show("p-region", () => html`<p>${t.date(day)} ${t.number(1234567.5)} ${t("bye")}</p>`);
  const said = vi.spyOn(console, "error").mockImplementation(() => {});
  expect(el.textContent).toBe("31/12/2026 1,234,567.5 Bye");
  settings.locale = "es"; flush();
  expect(el.textContent).toBe("31/12/2026 1,234,567.5 Bye");
  await g.no(); flush(); said.mockRestore();
  expect(el.textContent).toBe("31/12/2026 1,234,567.5 Bye");
  settings.locale = "en"; flush();
  expect(el.textContent).toBe("12/31/2026 1,234,567.5 Bye");
});
it("a text with the key `default`, from fetch()", async () => {
  const settings = store({ locale: "es" }), t = i18n(settings, { en: { ...en, default: "Default" }, es: async () => ({ ...es, default: "Estándar" }) });
  t("bye"); await wait();
  expect([t("bye"), t("default")]).toEqual(["Adiós", "Estándar"]);
});
it.each(["react", "preact"])("%s: a component that reads something else of the store reads `locale` with it, as the guide says", async (name) => {
  const settings = store({ locale: "en", theme: "dark" }), g = gate(es), t = i18n(settings, { en, es: g.load }), at = document.body.appendChild(document.createElement("div"));
  const Greeting = (h: any, useJods: any) => () => { const { theme, locale } = useJods(settings); return h("p", { lang: locale }, theme, " ", t("bye")); };
  if (name === "react") {
    const { act, createElement } = (await import("react")) as any, { createRoot } = await import("react-dom/client"), { useJods } = await import("../../react-integration");
    (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
    act(() => createRoot(at).render(createElement(Greeting(createElement, useJods))));
    await act(async () => { settings.locale = "es"; await wait(); await g.ok(); });
  } else {
    const { h, render } = await import("preact"), { useJods } = await import("../../preact-integration");
    render(h(Greeting(h, useJods), null), at); await wait();
    settings.locale = "es"; await wait(); await g.ok(); await wait();
  }
  expect(at.textContent).toBe("dark Adiós");
});
