/**
 * Optional localization (`jods/i18n`).
 *
 * Only the language is in a store, the texts are JSON. Call `t` while rendering, so that a component follows the language.
 * Import from `jods/i18n`, so apps that do not use it pay 0 bytes.
 *
 * @example
 * ```ts
 * import { store } from "jods";
 * import { i18n } from "jods/i18n";
 * import en from "./locales/en.json";
 *
 * const settings = store({ locale: "en" });
 * const t = i18n(settings, { en, es: () => import("./locales/es.json") });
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
export type Translator<K extends string = any> = {
  (key: K, values?: TranslateValues): string;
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

/** A loader can give a module, a CommonJS interop object, or the texts themselves. A text key named `default` stays a text. */
function texts(m: any): any {
  const d = m?.default; // d: the default export, when the loader wrapped the texts
  return d && typeof d == "object" && (m[Symbol.toStringTag] == "Module" || m.__esModule || (Object.keys(m) as any) == "default") ? d : m;
}

function walk(tree: unknown, path: string): unknown {
  // walk: resolve dotted message key
  for (const part of path.split(".")) {
    // part: one key segment. Own keys only: "constructor.name" is not a message.
    if (tree == null || typeof tree !== "object" || !Object.hasOwn(tree, part))
      return undefined;
    tree = (tree as any)[part];
  }
  return tree;
}

function fill(template: string, values?: TranslateValues): string {
  // fill: replace {name} tokens
  if (!values) return template;
  return template.replace(/\{(\w+)\}/g, (m, name: string) => {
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

/** Keys of the texts, with dots: `"hello" | "cart.items"`. */
type Keys<T> = T extends any // of each language, where several are there
  ? { [K in keyof T & string]: T[K] extends string | { other: string } ? K : `${K}.${Keys<T[K]>}` }[keyof T & string]
  : never;
/** The texts of one language: a tree, or what a loader gives back. */
type TreeOf<L> = L extends (...args: any[]) => any // L: a tree, or a function that loads one
  ? Awaited<ReturnType<L>> extends infer R // R: the loaded module or tree
    ? R extends { default: infer D } // D: JSON from `import()`
      ? D
      : R
    : never
  : L;
/** The texts of the languages, also those that a typed loader gives back. */
type Known<M> = { [L in keyof M]: TreeOf<M[L]> }[keyof M];
/** A language, or a function that loads it: `() => import("./locales/es.json")`. */
export type Language = MessageTree | (() => Promise<any>);

/**
 * `t()` for the language in `settings.locale`. `languages`: the first one is used where a text is missing.
 *
 * Only the language is in the store. The texts are not: they never change one by one, so nobody has to follow them, and they
 * are not saved, sent or taken back. A new language draws everything again that used `t`.
 */
export function i18n<M extends Record<string, Language>>(settings: { locale: string }, languages: M): Translator<[Keys<Known<M>>] extends [never] ? string : Keys<Known<M>>>;
/** With the texts in the store, as `messages`. */
export function i18n(state: I18nState): Translator<string>;
export function i18n(state: any, languages?: any): any {
  const own = languages && { ...languages }, low: any = {}; // own: copy of languages. low: lower-case tag to the name in `own`
  let first: string | undefined; // first: first language name, used when a text is missing
  if (own) for (const k in own) { // k: language name. the first spelling stays, so a later case-duplicate does not hide it
    first ??= k;
    low[k.toLowerCase()] ??= k;
  }
  let shown: [name: string, tag: string] = [first!, first!]; // shown: the last language that was there. It stays until the next one is loaded, with its region
  let asked = "", valid = ""; // asked: the last tag Intl was asked about. valid: that tag, or the language name when Intl rejected it
  /** Which of `own` to show, and the language for `Intl`. With `es` there and no `es-MX`, somebody from Mexico sees the texts of `es`, and the numbers of Mexico. */
  const now = (): [name: string, tag: string] => {
    const tag = state.locale;
    if (!own) return [tag, tag];
    let name = `${tag}`;
    if (!Object.hasOwn(own, name)) {
      while (name && !low[name.toLowerCase()]) name = name.replace(/-?[^-]*$/, "");
      name = low[name.toLowerCase()] || first!;
    }
    const load = own[name];
    if (typeof load === "function") {
      own[name] = 0; // on its way
      load().then(
        (m: any) => {
          own[name] = texts(m);
          state[Symbol.for("jods.n")]?.wake("locale"); // who read the language is asked again. Nothing was written
        },
        (e: unknown) => {
          own[name] = load; // the next one who asks tries again
          console.error(e);
        }
      );
    }
    if (own[name]) {
      let use = `${tag}-`.startsWith(`${name}-`) ? `${tag}` : name; // use: tag for Intl
      if (use != asked) {
        asked = use;
        try {
          Intl.NumberFormat(use);
        } catch {
          use = name;
        }
        valid = use;
      } else use = valid;
      shown = [name, use];
    }
    return shown;
  };
  const t = ((key: string, values?: TranslateValues) => {
    const [name, tag] = now(), all = own || state.messages, other = own ? first : state.fallback;
    return resolve(all?.[name], key, values, tag) ?? (other && other !== name ? resolve(all?.[other], key, values, other) : undefined) ?? key;
  }) as Translator;

  const fmt = (C: any, args: any[], options?: object) => (intl(C, now()[1], options) as any).format(...args); // fmt: cached Intl format. C: Intl constructor
  t.number = (value, options) => fmt(Intl.NumberFormat, [value], options);
  t.currency = (value, currency, options) => fmt(Intl.NumberFormat, [value], { ...options, style: "currency", currency });
  t.date = (value, options) => fmt(Intl.DateTimeFormat, [value instanceof Date ? value : new Date(value)], options);
  t.relativeTime = (value, unit, options) => fmt(Intl.RelativeTimeFormat, [value, unit], options);
  t.list = (values, options) => fmt(Intl.ListFormat, [Array.from(values)], options);
  return t;
}
