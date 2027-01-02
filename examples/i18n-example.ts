/**
 * Opt-in localization with `jods/i18n`.
 *
 * Only the language is in the store. The texts are plain JSON (`examples/locales/*.json`).
 * The first language is there from the start. The others are loaded when somebody asks for them.
 */
import { onUpdate, store } from "../src";
import { i18n } from "../src/i18n";
import en from "./locales/en.json";

export const settings = store({ locale: "en" });

export const t = i18n(settings, {
  en, // the first one is used where a text is missing
  es: () => import("./locales/es.json"),
  fr: () => import("./locales/fr.json"),
});

console.log(t("cart.items", { count: 1 })); // 1 item

// Runs again when another language is there, as a component does
onUpdate(settings, () => {
  console.log(settings.locale, "->", t("hello", { name: "Ada" }));
  console.log(t("cart.items", { count: 3 }));
  console.log(`${t("priceLabel")}: ${t.currency(19.99, "USD")}`);
});

settings.locale = "es"; // Hello, Ada! until the texts are loaded, then ¡Hola, Ada!
