export const JODS_VERSION = "6.0.0";
export const MCP_NAME = "jods-mcp";
export const MCP_VERSION = "0.1.0";

export const SUBPATHS = [
  "jods",
  "jods/element",
  "jods/h",
  "jods/html",
  "jods/html/hydrate",
  "jods/list",
  "jods/history",
  "jods/live",
  "jods/live/server",
  "jods/persist",
  "jods/persist/adapters",
  "jods/persist/filter",
  "jods/persist/local",
  "jods/persist/session",
  "jods/persist/indexeddb",
  "jods/sync",
  "jods/sync/protect",
  "jods/stream",
  "jods/batch",
  "jods/diff",
  "jods/i18n",
  "jods/react",
  "jods/preact",
  "jods/zod",
] as const;

export type JodsSubpath = (typeof SUBPATHS)[number];

/** Up to jods 4.8. Later versions have the types next to the JavaScript. */
export const OLD_SUBPATH_DTS: Record<JodsSubpath, string> = {
  jods: "dist/index.d.ts",
  "jods/element": "dist/element/index.d.ts",
  "jods/h": "dist/h/index.d.ts",
  "jods/html": "dist/html/index.d.ts",
  "jods/html/hydrate": "dist/html-hydrate.d.ts",
  "jods/list": "dist/list/index.d.ts",
  "jods/history": "dist/history/index.d.ts",
  "jods/live": "dist/live.d.ts",
  "jods/live/server": "dist/live-server.d.ts",
  "jods/persist": "dist/persist/index.d.ts",
  "jods/persist/adapters": "dist/persist-adapters.d.ts",
  "jods/persist/filter": "dist/persist-filter.d.ts",
  "jods/persist/local": "dist/persist/local.d.ts",
  "jods/persist/session": "dist/persist/session.d.ts",
  "jods/persist/indexeddb": "dist/persist/indexeddb.d.ts",
  "jods/sync": "dist/sync/index.d.ts",
  "jods/sync/protect": "dist/sync-protect.d.ts",
  "jods/stream": "dist/stream/index.d.ts",
  "jods/batch": "dist/batch/index.d.ts",
  "jods/diff": "dist/diff/index.d.ts",
  "jods/i18n": "dist/i18n/index.d.ts",
  "jods/react": "dist/react-integration.d.ts",
  "jods/preact": "dist/preact-integration.d.ts",
  "jods/zod": "dist/zod.d.ts",
};

export const SUBPATH_JS: Record<JodsSubpath, string> = {
  jods: "dist/index.js",
  "jods/element": "dist/element.js",
  "jods/h": "dist/h.js",
  "jods/html": "dist/html.js",
  "jods/html/hydrate": "dist/html-hydrate.js",
  "jods/list": "dist/list.js",
  "jods/history": "dist/history.js",
  "jods/live": "dist/live.js",
  "jods/live/server": "dist/live-server.js",
  "jods/persist": "dist/persist.js",
  "jods/persist/adapters": "dist/persist-adapters.js",
  "jods/persist/filter": "dist/persist-filter.js",
  "jods/persist/local": "dist/persist-local.js",
  "jods/persist/session": "dist/persist-session.js",
  "jods/persist/indexeddb": "dist/persist-indexeddb.js",
  "jods/sync": "dist/sync.js",
  "jods/sync/protect": "dist/sync-protect.js",
  "jods/stream": "dist/stream.js",
  "jods/batch": "dist/batch.js",
  "jods/diff": "dist/diff.js",
  "jods/i18n": "dist/i18n.js",
  "jods/react": "dist/react.js",
  "jods/preact": "dist/preact.js",
  "jods/zod": "dist/zod.js",
};

/** The first thing an agent reads about this server, in every session. Keep it short. */
export const INSTRUCTIONS = `jods is a small state library for the browser, with its own Web Components. It is not like React or Lit in the details, so do not write it from memory.
1. New app: get_jods_example without a topic (a form, a list, saved state, undo). Other jobs: the topics of that tool. The code is TypeScript; in JavaScript, leave out the types: e => form.name = e.target.value.
2. Rules for one kind of component: recommend_jods_pattern.
3. Before you finish: run check_jods_usage on each file, and fix what it finds.`;

/** For every component. People get the same rules, with reasons, in the "Which Tool When" guide. */
export const RULES = [
  "render() runs again when something it read changes. No subscribe, no store field.",
  "Change the part you mean: store.votes[id]++, store.items.push(x), item.done = true. A copied parent renders every reader.",
  "Several writes in one event are already one render.",
  "In render(), read the keys you show, not json(store): that renders after every change (before 5.0, the element does not follow it).",
  "Little `this`: take what you need out of the element, render({ user, state }). Only read and return there, no bookkeeping.",
  "render() returns one html`...` template. For a bare list: html`${rows}`.",
  "A part without its own state can be a function: const badge = user => html`<b>${user.name}</b>`, used as ${badge(user)}.",
  "Only if it is there: ${user.note && html`...`}. For a number, count > 0 && html`...`, because 0 shows.",
  'Props: static props = { user: null }, passed in with .user=${user}. Register after the class: UserCard.define("user-card").',
  "A component is an HTML element, and that has remove(), append() and closest() already: call yours removeItem().",
] as const;

const KEYS = "key=${id} on each row.";
const TYPING = "Undo for typed text: history(store) is enough. It is one step until a pause of a second or another change.";

/** Added to RULES for these roles. */
export const ROLE_RULES: Record<string, readonly string[]> = {
  list: [
    KEYS,
    "Over 1,000 rows with several changes a second: one component per row, with the row passed as a property (example: rows).",
    "A computed() over 1,000 rows or more: loop over json(store).list, not store.list or json(store.list).",
  ],
  "hot-path": [
    "Many rows: one component per row, with the row passed as a property (example: rows).",
    "Move the part that changes often into its own component.",
    "Hundreds of changes a second, for example from a socket: draw once per frame, update() { this.frame ||= requestAnimationFrame(() => { this.frame = 0; super.update(); }); }",
  ],
  form: [
    "@submit on the form, not @click on its button. It does not reload the page, so no preventDefault().",
    'type="button" on every button that should not send the form.',
    ".value=${form.name} with @input, .checked=${...} with @change.",
    "A form with Save needs no copied draft: name= and value=${todo.text} on the fields, read them in @submit with FormData (example: edit). Not .value= there, and .defaultValue= in a <textarea>.",
    TYPING,
  ],
  inspector: [KEYS, TYPING],
  modal: [
    "Use <dialog> with <form method=\"dialog\">: the browser then handles focus, Escape and closing. Call showModal() in the click handler.",
  ],
};
