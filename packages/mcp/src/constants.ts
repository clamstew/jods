export const JODS_VERSION = "4.0.0";
export const MCP_NAME = "jods-mcp";
export const MCP_VERSION = "0.1.0";

export const SUBPATHS = [
  "jods",
  "jods/element",
  "jods/h",
  "jods/html",
  "jods/list",
  "jods/history",
  "jods/persist",
  "jods/persist/adapters",
  "jods/persist/local",
  "jods/persist/session",
  "jods/persist/indexeddb",
  "jods/sync",
  "jods/stream",
  "jods/batch",
  "jods/i18n",
  "jods/react",
  "jods/preact",
  "jods/react-router",
  "jods/remix",
  "jods/zod",
] as const;

export type JodsSubpath = (typeof SUBPATHS)[number];

export const SUBPATH_DTS: Record<JodsSubpath, string> = {
  jods: "dist/index.d.ts",
  "jods/element": "dist/element/index.d.ts",
  "jods/h": "dist/h/index.d.ts",
  "jods/html": "dist/html/index.d.ts",
  "jods/list": "dist/list/index.d.ts",
  "jods/history": "dist/history/index.d.ts",
  "jods/persist": "dist/persist/index.d.ts",
  "jods/persist/adapters": "dist/persist-adapters.d.ts",
  "jods/persist/local": "dist/persist/local.d.ts",
  "jods/persist/session": "dist/persist/session.d.ts",
  "jods/persist/indexeddb": "dist/persist/indexeddb.d.ts",
  "jods/sync": "dist/sync/index.d.ts",
  "jods/stream": "dist/stream/index.d.ts",
  "jods/batch": "dist/batch/index.d.ts",
  "jods/i18n": "dist/i18n/index.d.ts",
  "jods/react": "dist/react-integration.d.ts",
  "jods/preact": "dist/preact-integration.d.ts",
  "jods/react-router": "dist/react-router-integration.d.ts",
  "jods/remix": "dist/remix-integration.d.ts",
  "jods/zod": "dist/zod.d.ts",
};

export const SUBPATH_JS: Record<JodsSubpath, string> = {
  jods: "dist/index.js",
  "jods/element": "dist/element.js",
  "jods/h": "dist/h.js",
  "jods/html": "dist/html.js",
  "jods/list": "dist/list.js",
  "jods/history": "dist/history.js",
  "jods/persist": "dist/persist.js",
  "jods/persist/adapters": "dist/persist-adapters.js",
  "jods/persist/local": "dist/persist-local.js",
  "jods/persist/session": "dist/persist-session.js",
  "jods/persist/indexeddb": "dist/persist-indexeddb.js",
  "jods/sync": "dist/sync.js",
  "jods/stream": "dist/stream.js",
  "jods/batch": "dist/batch.js",
  "jods/i18n": "dist/i18n.js",
  "jods/react": "dist/react.js",
  "jods/preact": "dist/preact.js",
  "jods/react-router": "dist/react-router.js",
  "jods/remix": "dist/remix.js",
  "jods/zod": "dist/zod.js",
};

export const AGENT_PRECEDENCE = [
  "jods/html (#1 default: normal HTML, keeps focus)",
  "jods/h (#2: smallest markup helper, makes new elements on each render)",
  "plain jods/element (#3: you change the DOM yourself)",
] as const;

export const STATIC_PROPS_GUIDANCE =
  "Use store() or an id/index into a store for mutable collections. Treat static props array/object defaults as read-only and reassign a new array or object instead of calling .push() or other in-place mutators.";

export const AUTO_TRACK_GUIDANCE =
  "JodsElement.render() auto-tracks store reads. Do not declare store or stores unless a store must repaint even when a given render does not read it.";

export const HYDRATE_GUIDANCE =
  "Opt in with static hydrate = true to keep existing Light DOM or open Declarative Shadow DOM until the first update. Pair open DSD with static shadow = true. Development warns if an open shadowRoot exists without static shadow. Prefer ClassName.define(\"...\") after the class body. Until the first update, @event handlers in the template do nothing, and the update replaces the old elements (focus is lost). If the HTML is already right, leave this off and change the existing elements in render().";

/** What costs least at run time. People get the same rules, with reasons, in the "Which Tool When" guide. */
export const EFFICIENCY_RULES = [
  "Change the part you mean: store.votes[id]++, store.items.push(x). Copying the parent renders every reader.",
  "Several writes in one event are already one render. Use batch() only when onUpdate, subscribe, or history without throttleMs listens.",
  "Do not call json(store) in render(); it does not track nested changes. For 1,000 rows or more, loop over json(store).list (not json(store.list)) inside computed().",
  "Text undo: history(store, { throttleMs: 300 }), and flush() on blur.",
  "Name a history after its store: counterHistory = history(counter).",
  "Over 1,000 rows with several changes a second: one component per row, with the row passed as a property.",
  "Rows that move or hold inputs need identity: key=${id} in jods/html, or reconcileList from jods/list with jods/h.",
  "Import only the entry you use: jods/persist/local instead of jods/persist when localStorage is enough.",
] as const;
