/** The names in each entry of the released jods. Made by scripts/write-exports.mjs. */
export const EXPORTS: Record<string, readonly string[]> = {
  "jods": "computed ComputedValue ComputeFunction flush isComputed json onUpdate store Store StoreData StoreState Subscriber Unsubscribe UnwrapComputedStore UnwrapComputedValue".split(" "),
  "jods/element": "ancestor define JodsElement JodsElementConstructor JodsRenderChild JodsRenderResult JodsStoreLike".split(" "),
  "jods/h": "h HChild HProps".split(" "),
  "jods/html": "html HtmlResult HtmlValue render".split(" "),
  "jods/html/hydrate": "html HtmlResult HtmlValue render".split(" "),
  "jods/list": "ListKeyFn ListRenderFn reconcileList".split(" "),
  "jods/history": "history History HistoryOptions".split(" "),
  "jods/live": "Link persist Stop sync".split(" "),
  "jods/live/server": "persist serve ServeOptions".split(" "),
  "jods/stream": "attachSource fromLineStream SchemaLike stream StreamApply streamFromBroadcastChannel StreamFunctionSource StreamInto StreamOptions StreamSchema StreamSource StreamTeardown".split(" "),
  "jods/batch": "batch beginBatch commitBatch isBatchActive".split(" "),
  "jods/diff": "diff DiffResult".split(" "),
  "jods/i18n": "i18n I18nMessages I18nState MessageTree PluralForms TranslateValues Translator".split(" "),
  "jods/react": "computed ComputedValue createDebugger isComputed json onUpdate store Store StoreData StoreState Subscriber Unsubscribe UnwrapComputedValue useJods".split(" "),
  "jods/preact": "computed ComputedValue isComputed json onUpdate store Store StoreData StoreState Subscriber Unsubscribe UnwrapComputedValue useJods".split(" "),
  "jods/zod": "j jod".split(" "),
};
