# Size experiments that are not in jods

Each idea was built and measured alone: gzip bytes of an app with `store`, `jods/element` and `jods/html`, after bundling. Changes below about 5 bytes are noise of gzip.

Each row has a patch in this folder. To try one: check out the commit in the last column, then `git apply <patch>`. These are quick tests, most of them without a run of the unit tests. The ideas that paid are on the branch `claude/smaller`.

| No. | Idea | Bytes | Why not | Commit |
|---|---|---:|---|---|
| [1](01-tag-every-signal-when-it-is-made-no-deferral-for.patch) | Tag every signal when it is made, no deferral for untagged signals | -13 | changes what a signal made outside a store does | `07cdac248` |
| [2](02-key-list-from-one-set-of-three-lists.patch) | Key list from one Set of three lists | +9 | larger | `07cdac248` |
| [3](03-key-list-from-the-target-and-the-computed-keys-o.patch) | Key list from the target and the computed keys only | -17 | number-like keys come in another order (breaking) | `07cdac248` |
| [4](04-start-values-in-one-branch.patch) | Start values in one branch | +5 | larger in this form; a shorter form is in the winners | `07cdac248` |
| [5](05-store-is-createstore.patch) | `store()` is `createStore` | -5 | not worth the change | `07cdac248` |
| [6](06-traps-of-nested-objects-as-arrow-functions.patch) | Traps of nested objects as arrow functions | +2 | larger | `07cdac248` |
| [7](07-look-up-the-wrapper-of-a-tracker-once.patch) | Look up the wrapper of a tracker once | +1 | larger; another form is in the winners | `07cdac248` |
| [8](08-tojson-through-getstate-impl.patch) | `toJSON` through `getState_impl` | 0 | no gain | `07cdac248` |
| [9](09-names-of-the-array-methods-as-a-regex.patch) | Names of the array methods as a regex | -3 | not worth the change | `07cdac248` |
| [10](10-string-keys-instead-of-symbol-for-on-the-store-c.patch) | String keys instead of `Symbol.for()` on the store context | -4 | not worth the change | `07cdac248` |
| [11](11-plain-field-names-for-three-of-those-keys.patch) | Plain field names for three of those keys | -28 | jods/history, formal checks and tests look them up by symbol | `c3ac2a575` |
| [12](12-plain-field-names-for-all-four.patch) | Plain field names for all four | -30 | `STORE_QUIET` is also looked up on values that come from users | `c3ac2a575` |
| [13](13-one-regex-for-the-style-of-a-subscriber.patch) | One regex for the style of a subscriber | +2 | larger | `07cdac248` |
| [14](14-no-isproxy-only-raw.patch) | No `__isProxy`, only `__raw` | -25 | data with its own `__raw` key would be read wrongly | `07cdac248` |
| [15](15-no-string-prop-in-the-traps.patch) | No `String(prop)` in the traps | -6 | not worth the change | `07cdac248` |
| [16](16-bind-the-traps-in-a-loop.patch) | Bind the traps in a loop | +7 | larger | `07cdac248` |
| [17](17-setstate-with-one-more-set.patch) | `setState()` with one more Set | -9 | the shared `deliver()` in the winners is better | `07cdac248` |
| [18](18-one-set-per-notification.patch) | One Set per notification | -11 | every write with one subscriber would make a Set | `07cdac248` |
| [19](19-firsterror-without-a-const.patch) | `firstError ??=` without a const | +22 | larger, and it would skip calls | `07cdac248` |
| [20](20-getstate-subscribe-in-one-object-per-store.patch) | `getState`, `subscribe`, … in one object per store | +2 | larger | `07cdac248` |
| [21](21-html-results-of-functions-in-one-path.patch) | html(): results of functions in one path | 0 | no gain | `07cdac248` |
| [22](22-html-one-node-field-per-part.patch) | html: one node field per part | -8 | -3 on the later code | `07cdac248` |
| [23](23-html-one-place-that-adds-attribute-text.patch) | html: one place that adds attribute text | -1 | not worth the change | `07cdac248` |
| [24](24-html-string-v-as-template-text.patch) | html: `String(v)` as template text | -5 | -3 on the later code | `07cdac248` |
| [25](25-html-keep-the-caret-only-when-text-is-added-at-o.patch) | html: keep the caret only when text is added at one end | -39 | the caret jumps in other edits | `07cdac248` |
| [26](26-html-skip-test-as-typeof-v-boolean.patch) | html: skip test as `typeof v == "boolean"` | -2 | not worth the change | `07cdac248` |
| [27](27-html-template-cache-inside-the-compiler.patch) | html: template cache inside the compiler | +11 | larger | `07cdac248` |
| [28](28-html-one-helper-for-two-loops.patch) | html: one helper for two loops | -3 | not worth the change | `07cdac248` |
| [29](29-html-no-removal-of-left-over-nodes.patch) | html: no removal of left-over nodes | -19 | nodes that other code added stay on the page | `07cdac248` |
| [30](30-html-no-guards-for-missing-nodes.patch) | html: no guards for missing nodes | -3 | not worth the change | `07cdac248` |
| [31](31-element-one-path-for-null-node-and-list.patch) | element: one path for null, node and list | -4 | not worth the change | `07cdac248` |
| [32](32-element-test-for-simple-values-as-a-regex.patch) | element: test for simple values as a regex | -6 | not worth the change | `07cdac248` |
| [33](33-element-style-sheets-with-has-get.patch) | element: style sheets with has/get | +11 | larger | `07cdac248` |
| [34](34-element-define-asks-customelements-first.patch) | element: `define()` asks customElements first | -1 | not worth the change | `07cdac248` |
| [35](35-element-only-the-kebab-case-name-of-an-attribute.patch) | element: only the kebab-case name of an attribute | -5 | camel-case attributes in HTML stop working | `07cdac248` |
| [36](36-element-observedattributes-without-a-setter.patch) | element: `observedAttributes` without a setter | -26 | a class can no longer set it (breaking) | `07cdac248` |
| [37](37-rollup-smallest-tree-shaking-preset.patch) | Rollup: smallest tree-shaking preset | +3 | larger | `07cdac248` |
| [38](38-rollup-compact-output.patch) | Rollup: compact output | 0 | no gain | `07cdac248` |
| [39](39-html-templates-read-by-two-regexes-first-form.patch) | html: templates read by two regexes, first form | -67 | wrong templates give another result, and `<h${n}>` throws | `07cdac248` |
| [40](40-html-two-regexes-second-form.patch) | html: two regexes, second form | -64 | same | `07cdac248` |
| [41](41-html-two-regexes-third-form.patch) | html: two regexes, third form | -55 | same | `07cdac248` |
| [42](42-html-two-regexes-fourth-form.patch) | html: two regexes, fourth form | -63 | same | `07cdac248` |
| [43](43-look-at-the-subscriber-style-once.patch) | Look at the subscriber style once | +2 | larger | `c3ac2a575` |
| [44](44-one-test-for-computed-keys-fewer.patch) | One test for computed keys fewer | +3 | larger | `c3ac2a575` |
| [45](45-no-short-path-for-a-read-by-a-known-subscriber.patch) | No short path for a read by a known subscriber | -17 | one more Map lookup in every read inside a subscriber; speed not measured | `c3ac2a575` |
| [46](46-tag-signals-with-foreach.patch) | Tag signals with `forEach` | +4 | larger | `c3ac2a575` |
| [47](47-nested-reads-always-go-through-makereactive.patch) | Nested reads always go through `makeReactive` | -5 | one more call in every nested read | `c3ac2a575` |
| [48](48-element-hydrate-test-without.patch) | element: hydrate test without `!!` | +2 | larger | `c3ac2a575` |
| [49](49-element-tracker-without-a-list.patch) | element: tracker without a list | 0 | no gain | `c3ac2a575` |
| [50](50-element-hydrate-test-done-once.patch) | element: hydrate test done once | +3 | larger | `c3ac2a575` |
| [51](51-html-node-list-with-for-of.patch) | html: node list with `for..of` | +4 | larger | `c3ac2a575` |
| [52](52-html-boolean-and-normal-attributes-in-one-path.patch) | html: boolean and normal attributes in one path | 0 | no gain | `c3ac2a575` |
| [53](53-html-shorter-issvgcontext.patch) | html: shorter `isSvgContext` | 0 | no gain | `c3ac2a575` |

## Without a patch

| Idea | Bytes | Why not |
|---|---:|---|
| Short names for internal fields (`signals`, `subscribers`, `holes`, …) by a fixed table in esbuild (`mangleProps`) | about -100 | each short name could collide with other fields, tests and formal checks read the long names in `dist`; only 1 % |
| ES2022 instead of ES2020 output | about -65 | Node 14, webpack 5 with acorn 8.0.4, Rollup 1.32 and Terser 5.2 work with 4.5.0 and could not read it |
| Array methods: one rule for all signals of an array | -10 | key-list readers run in another order |
| Terser after esbuild | store +2 kB | it drops the `PURE` marks, so bundlers keep code that is not used |

## What each feature costs

Each piece was removed alone, at commit `07cdac248` (app: 9652 bytes). The numbers do not add up: pieces share code.

| Feature | Bytes |
|---|---:|
| Store: `subscribe()` and its notifications | 1014 |
| Store: nested objects and arrays react | 889 |
| Store: `setState()` | 224 |
| Store: hooks for `batch()` | 169 |
| Store: array methods in one step | 147 |
| Store: property descriptors | 93 |
| Store: `getState()` and `toJSON()` | 79 |
| Store: find out if a subscriber takes `(state, previous)` | 71 |
| Store: key lists of nested objects are tracked | 59 |
| Store: deleted keys | 34 |
| Store: `skipInitialCall` | 32 |
| Store: an error in one reader does not stop the others | 7 |
| Element: `static props` | 406 |
| Element: `store` and `stores` fields | 324 |
| Element: `static shadow` and `static styles` | 127 (styles alone 87) |
| Element: `static hydrate` | 81 |
| Element: plain nodes and lists from `render()` | 58 |
| Element: `signal` | 37 |
| html: template reader | 599 |
| html: caret stays in place | 171 |
| html: node order, focus, `moveBefore` | 131 |
| html: keys | 119 |
| html: SVG | 95 |
| html: several values in one attribute | 80 |
| html: forms do not reload the page | 70 |
| html: properties before a component is in the page | 57 |
| html: `render()` of a container that is drawing | 52 |
| html: `DocumentFragment` values | 39 |
| html: nodes that move between places | 15 |

## Only with a breaking change

Measured at commit `df197423c` (app: 9100 bytes in this measurement).

| Change | Bytes |
|---|---:|
| Subscribers get no `(state, previous)` | -594 |
| The same, and no `setState()` | -775 |
| The same, and no `toJSON()` and `skipInitialCall` | -807 |

These are builds to measure with, not finished code.
