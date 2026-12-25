/**
 * Opt-in localization with `jods/i18n`.
 *
 * Locale + message dictionaries live in an ordinary jods store.
 * JSON catalogs per locale stay plain data (`examples/locales/*.json`).
 *
 * Import the fallback locale statically so the first render is sync.
 * Load other locales with dynamic `import()` so the initial bundle
 * does not pull in every language up front.
 */
import { store, onUpdate } from "../src";
import { i18n, type I18nState } from "../src/i18n";
import en from "./locales/en.json";

export const i18nStore = store<I18nState>({
  locale: "en",
  fallback: "en",
  messages: { en },
});

export const t = i18n(i18nStore);

const localeLoaders: Record<string, () => Promise<{ default: I18nState["messages"][string] }>> = {
  es: () => import("./locales/es.json"),
  fr: () => import("./locales/fr.json"),
};

let pendingLocale: string | null = null;

/** Load a non-default locale JSON on demand, then flip `locale`. */
export async function setLocale(code: string) {
  pendingLocale = code;
  if (!i18nStore.messages[code]) {
    const load = localeLoaders[code];
    if (!load) throw new Error(`Unknown locale: ${code}`);
    const mod = await load();
    if (pendingLocale !== code) return; // stale request
    i18nStore.messages[code] = mod.default;
  }
  if (pendingLocale !== code) return;
  i18nStore.locale = code;
}

console.log(t("hello", { name: "Ada" })); // Hello, Ada!
console.log(t("cart.items", { count: 1 })); // 1 item
console.log(t("cart.items", { count: 3 })); // 3 items
console.log(`${t("priceLabel")}: ${t.currency(19.99, "USD")}`);

onUpdate(i18nStore, () => {
  console.log("locale ->", i18nStore.locale);
  console.log(t("hello", { name: "Ada" }));
  console.log(t("cart.items", { count: 3 }));
  console.log(t.number(1234.5));
});

void (async () => {
  await setLocale("es");
  await setLocale("fr");
})();
