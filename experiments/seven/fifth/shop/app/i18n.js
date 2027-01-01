import { store } from "jods";
import { i18n } from "jods/i18n";
import { settings } from "./stores.js";
import en from "./locale-en.js";

export const i18nStore = store({ locale: "en", fallback: "en", messages: { en } });
export const t = i18n(i18nStore);
const loaders = { de: () => import("./locale-de.js") };
let pending = null;
export async function setLocale(code) {
  pending = code;
  if (!i18nStore.messages[code]) {
    const mod = await loaders[code]();
    if (pending !== code) return;
    i18nStore.messages[code] = mod.default;
  }
  if (pending !== code) return;
  i18nStore.locale = code;
}
export const money = n => t.currency(n, settings.currency);
