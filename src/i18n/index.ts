/**
 * Optional localization helpers (`jods/i18n`).
 *
 * Locale and message dictionaries live in an ordinary jods store (or any
 * plain object with the same shape). Call `t` during render so tracked
 * reads of `locale` / `messages` update UI when the locale changes.
 * Import from `jods/i18n` so unused apps pay 0 bytes on the main entry.
 *
 * @example
 * ```ts
 * import { store } from "jods";
 * import { i18n } from "jods/i18n";
 * import en from "./locales/en.json";
 *
 * // Static import for the fallback locale (sync first render).
 * // Dynamic import() for other locales so they stay out of the initial bundle.
 * const i18nStore = store({
 *   locale: "en",
 *   fallback: "en",
 *   messages: { en },
 * });
 * const t = i18n(i18nStore);
 * const loaders = {
 *   es: () => import("./locales/es.json"),
 *   fr: () => import("./locales/fr.json"),
 * };
 * async function setLocale(code: string) {
 *   if (!i18nStore.messages[code]) {
 *     const mod = await loaders[code]();
 *     i18nStore.messages[code] = mod.default;
 *   }
 *   i18nStore.locale = code;
 * }
 *
 * t("hello", { name: "Ada" });
 * ```
 *
 * @packageDocumentation
 */

/** Nested message tree loaded from JSON (strings or plural form maps). */
export type MessageTree = {
  [key: string]: string | PluralForms | MessageTree;
};

/** Locale tag (`en`, `pt-BR`) → message tree (e.g. `{ en, es }` from `en.json` / `es.json`). */
export type I18nMessages = Record<string, MessageTree>;

/**
 * Plural forms keyed by `Intl.PluralRules` categories.
 * Prefer JSON objects: `{ "one": "{count} item", "other": "{count} items" }`.
 */
export type PluralForms = {
  zero?: string;
  one?: string;
  two?: string;
  few?: string;
  many?: string;
  other: string;
};

/** Store (or plain object) shape for `i18n()`. */
export type I18nState = {
  locale: string;
  fallback?: string;
  messages: I18nMessages;
};

/** Values for `{name}` interpolation inside message strings. */
export type TranslateValues = Record<
  string,
  string | number | boolean | Date | null | undefined
>;

/** Callable translator plus Intl format helpers bound to `state.locale`. */
export type Translator = {
  (key: string, values?: TranslateValues): string;
  number(value: number, options?: Intl.NumberFormatOptions): string;
  currency(
    value: number,
    currency: string,
    options?: Intl.NumberFormatOptions
  ): string;
  date(
    value: Date | number | string,
    options?: Intl.DateTimeFormatOptions
  ): string;
  relativeTime(
    value: number,
    unit: Intl.RelativeTimeFormatUnit,
    options?: Intl.RelativeTimeFormatOptions
  ): string;
  list(values: Iterable<string>, options?: Intl.ListFormatOptions): string;
};

const TOKEN = /\{(\w+)\}/g; // TOKEN: interpolation placeholder

function walk(tree: unknown, path: string): unknown {
  // walk: resolve dotted message key
  let cur: any = tree; // cur: current node
  const parts = path.split("."); // parts: key segments
  for (let i = 0; i < parts.length; i++) {
    // Own keys only: "constructor.name" is not a message.
    if (cur == null || typeof cur !== "object" || !Object.hasOwn(cur, parts[i]))
      return undefined;
    cur = cur[parts[i]];
  }
  return cur;
}

function fill(template: string, values?: TranslateValues): string {
  // fill: replace {name} tokens
  if (!values) return template;
  return template.replace(TOKEN, (m, name: string) => {
    // m: full match
    const v = Object.hasOwn(values, name) ? values[name] : null; // v: value for token
    return v == null ? m : String(v);
  });
}

const made = new Map<string, any>(); // made: Intl objects by constructor, locale and options

/** Intl constructors cost microseconds each; reuse one per locale and options. */
function intl<T>(
  C: new (locale: string, options?: any) => T,
  locale: string,
  options?: object
): T {
  const k = C.name + locale + JSON.stringify(options); // k: cache key
  let f = made.get(k); // f: formatter
  if (!f) made.set(k, (f = new C(locale, options)));
  return f;
}

function pick(
  forms: PluralForms,
  count: number,
  locale: string
): string {
  // pick: plural category string
  const rule = intl(Intl.PluralRules, locale).select(count); // rule: plural category
  return (forms as Record<string, string | undefined>)[rule] ?? forms.other;
}

function resolve(
  bag: MessageTree | undefined,
  key: string,
  values: TranslateValues | undefined,
  locale: string
): string | undefined {
  // resolve: message string for one locale bag
  const msg = walk(bag, key); // msg: looked-up message
  if (typeof msg === "string") return fill(msg, values);
  if (msg && typeof msg === "object" && typeof (msg as PluralForms).other === "string") {
    const count = Number(values?.count ?? 0); // count: plural count
    return fill(pick(msg as PluralForms, count, locale), values);
  }
  return undefined;
}

/**
 * Bind a translator to locale + messages state.
 *
 * Reads `state.locale`, `state.fallback`, and `state.messages` on each call so
 * a jods store proxy tracks those keys during render. Missing keys fall back
 * to `fallback` locale, then to the key string.
 */
export function i18n(state: I18nState): Translator {
  const t = ((key: string, values?: TranslateValues) => {
    const loc = state.locale; // loc: active locale
    const fb = state.fallback; // fb: fallback locale
    const msgs = state.messages; // msgs: message dictionaries
    const hit = resolve(msgs?.[loc], key, values, loc); // hit: primary translation
    if (hit != null) return hit;
    if (fb && fb !== loc) {
      const alt = resolve(msgs?.[fb], key, values, fb); // alt: fallback translation
      if (alt != null) return alt;
    }
    return key;
  }) as Translator;

  t.number = (value, options) =>
    intl(Intl.NumberFormat, state.locale, options).format(value);

  t.currency = (value, currency, options) =>
    intl(Intl.NumberFormat, state.locale, {
      ...options,
      style: "currency",
      currency,
    }).format(value);

  t.date = (value, options) =>
    intl(Intl.DateTimeFormat, state.locale, options).format(
      value instanceof Date ? value : new Date(value)
    );

  t.relativeTime = (value, unit, options) =>
    intl(Intl.RelativeTimeFormat, state.locale, options).format(value, unit);

  t.list = (values, options) =>
    intl(Intl.ListFormat, state.locale, options).format(Array.from(values));

  return t;
}
