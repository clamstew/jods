// i18n(settings, languages), together with computed(), getters, persist(), and with a language that comes late
import { expect, it } from "vitest";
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
