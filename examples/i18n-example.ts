/**
 * Opt-in localization with `jods/i18n`.
 *
 * Locale + message dictionaries live in an ordinary jods store.
 * JSON catalogs per locale stay plain data (`examples/locales/*.json`).
 */
import { store, onUpdate } from "../src";
import { i18n } from "../src/i18n";
import en from "./locales/en.json";
import es from "./locales/es.json";
import fr from "./locales/fr.json";

export const i18nStore = store({
  locale: "en",
  fallback: "en",
  messages: { en, es, fr },
});

export const t = i18n(i18nStore);

console.log(t("hello", { name: "Ada" })); // Hello, Ada!
console.log(t("cart.items", { count: 1 })); // 1 item
console.log(t("cart.items", { count: 3 })); // 3 items
console.log(`${t("priceLabel")}: ${t.currency(19.99, "USD")}`);

onUpdate(i18nStore, () => {
  console.log("locale →", i18nStore.locale);
  console.log(t("hello", { name: "Ada" }));
  console.log(t("cart.items", { count: 3 }));
  console.log(t.number(1234.5));
});

i18nStore.locale = "es";
i18nStore.locale = "fr";
