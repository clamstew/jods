# HTML first: the page is an HTML file, the script only has data and functions

## 1. The idea

The app is an HTML file that shows something before any script runs. Its attributes hold only names, paths and calls (`bind="item.name"`, `@click="move(item, -1)"`), and `page({ … })` connects them with plain data and typed functions. The page is drawn again after each event, so there are no proxies and no `update()`. Five things to learn: `:attribute`, `@event`, `bind`, `if`, `each`. In a `<template>` also `{path}` for text.

```html
<p><span :text="left()">0</span> left</p>
<button :disabled="!steps.canUndo()" @click="steps.undo()">Undo</button>
<ul>
  <template each="item of list.items">
    <li>
      <input type="checkbox" aria-label="Packed" bind="item.packed" />
      <input aria-label="Name" bind.lazy="item.name" />
      <button @click="move(item, 1)">Down</button>
    </li>
  </template>
</ul>
```

```ts
const list = saved("packing-list", { items: [] as Item[] }, (data) => data.items.every(isItem));
const steps = history(list);
const left = () => list.items.filter((item) => !item.packed).length;
page({ list, steps, left, move });
```

## 2. What would have proved it wrong (written before any code, the full text is in BEFORE.md)

| It is wrong if | Result |
| --- | --- |
| Not 20% fewer lines and tokens than lit-html, with all HTML counted | 33% and 21% fewer. **But not because of the HTML, see 4** |
| More than one tiny function per screen only because operators are not allowed | 4 in three apps: fine |
| A checker with real types needs more than about 200 lines | 152 as I wrote it, 244 after Prettier: about |
| JavaScript plus HTML is bigger than 16,011 B | 12,922 B: fine |
| A row of the table is more than 20% slower than lit-html | `tenth` 15% slower, the rest equal or faster, on a busy machine: fine, to be measured again |
| Taking over server HTML needs a second code path, or loses typed text | About 200 B on the same path, nothing lost: fine |
| It needs `eval` or a Trusted Types policy | Runs with `script-src 'self'; trusted-types 'none'`: fine |

## 3. The numbers

| Three apps, 51 of 51 tests | Lines | Tokens | JavaScript | HTML file |
| --- | ---: | ---: | ---: | ---: |
| **HTML first** | **310** | **3,815** | **11,018 B** | 1,904 B |
| jods 5.0.5 | 441 | 4,824 | 35,577 B | not counted |
| Preact with signals | 502 | 4,998 | 29,023 B | not counted |
| lit-html, plain objects | 463 | 4,813 | 16,011 B | not counted |
| *Control: lit-html with my comforts (`demo/ablation`)* | *296* | *3,614* | *16,796 B* | *not counted* |

My lines include doctype, head and body tags: 30 lines and 213 tokens that the others do not count. The library is 2,865 B, with saving and undo 3,240 B. lit-html with `live` and `repeat` is 4,315 B.

| 1,000 rows, ms, same run, 5 rounds | create | edit | tenth | select | swap | reverse | remove | add | memory kB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| HTML first | 66.9 | 2.5 | 29.2 | 0.5 | 4.9 | 49.0 | 4.9 | 72.7 | **467** |
| lit-html | 65.2 | 3.3 | 25.4 | 1.7 | 5.3 | 55.2 | 5.8 | 85.7 | 807 |
| jods main | 54.1 | 5.7 | 26.1 | 1.0 | 7.5 | 86.7 | 11.1 | 122.9 | 827 |

The machine was busy (all times are about twice too high), so only take from it: as fast as lit-html, with 40% less memory. Without the spaces between the tags of a row, `create` was 50.7 and `tenth` 20.3 in the same run.

| Slow 4G, processor 4 times slower, 7 rounds, middle | First paint | Script done |
| --- | ---: | ---: |
| Packing: HTML first, lit-html, jods | **296**, 492, 532 ms | 426, 433, 501 ms |
| Orders: HTML first, lit-html, jods | **288**, 496, 512 ms | 419, 440, 455 ms |

## 4. What got better, what got worse

**The control run is the important result.** HTML first beat lit-html by 33% of the lines. So I gave lit-html the same comforts and wrote the apps again: it needs 5% fewer tokens than HTML first, and also passes 51 of 51. Without the head both are the same. **The code got shorter because of four small things, not because of HTML:**

1. `bind`: a field shows and changes a value. It also knows what people do: no number is `null`, never over a text that is being typed, `bind.lazy` waits until the field is left. This replaces `.value=${live(…)}`, `@input`, `@blur` and drafts
2. The page is drawn after each event, and after the promise that a handler returns. No `update()`, no store
3. `history()` and `saved()` compare the JSON before each draw. What one event did is one undo step. 170 B and 200 B (jods: 4,742 B and 1,254 B, with more features)
4. No classes, no components that the app does not need

**What only HTML first gives:**

- Something to see 200 ms earlier, without a build step for it. The page can be read from top to bottom
- Server HTML is taken over by the normal code, also nested lists. In `demo/takeover` a list with 3 rows: the same nodes, 6 changes of the DOM (comments and empty texts), and what I typed in two fields, a checkbox and the focus before the script came was kept
- No `eval`, no `innerHTML`: `demo/takeover` runs with a strict CSP and Trusted Types. The text `{evil()}` from a user is only text
- **All types are checked.** `lib/check.mjs` turns the HTML into TypeScript (a loop for `each`, a condition for `if`) and asks tsc. `move(item, 2)` fails because `2` is not `1 | -1`. It finds 20 of my 20 planted mistakes with line and column. The first version found 17, then I fixed it, so this is not a blind test. tsc finds no wrong attribute or event name in lit templates
- One broken value is reported with its element, and the rest of the page goes on

**What got worse:** the app is in two languages and two files, and a rename in the editor does not reach the HTML. Plain data means that a change in `setInterval` needs `draw()`. While developing, the page notices this after one or two seconds and names the element. Each draw looks at each row, like lit-html.

**The browser of 2026** (Chromium 159 here, `demo/native.mjs`). Lines and tokens for the same thing in jods as people write it by hand, and native: dialog 26/208 and 8/84, menu 28/263 and 5/58, form errors 33/424 and 15/151. These are my own examples. Each library can use these, so it is not an argument for HTML first. But in HTML the dialog also opens before the script is there. `moveBefore()` keeps the focus when rows move, only the fallback is needed (about 50 B). `:user-invalid` replaces "touched" flags. New to me: **`<template for="rows">` replaces a marked part of the page without any script**, and `streamHTML()` exists (`demo/patch.mjs`). That is most of what htmx and Datastar do. From memory, not checked: Safari has no `moveBefore()` and `closedby`. Only Chromium has `<template for>`, `streamHTML()`, `interestfor` and the styled `<select>`. Popover, `commandfor`, `:user-invalid`, `:has()` work everywhere.

## 5. What is missing

| | Guess |
| --- | ---: |
| Editor support for the HTML (red lines, names, rename): a Volar plugin around `check.mjs` | 0 B |
| HTML in more than one file. The platform has no include, so a bigger app needs a build step or a server | 0 B, but breaks "no build" |
| The place of a row (`item, i of items`), another key than `id`, fields for files and `<select multiple>`, operators | 30, 20, 100, 150 B |
| A server part that fills the HTML from the same names. Today the server does it by hand and must keep the spaces of the template | separate |
| Undo keeps the whole JSON for each step: 78 kB for 1,000 items, 500 steps are 39 MB. Needs a limit by size | 30 B |
| 10,000 items cost 2.6 ms for the JSON at each draw, twice with saving and undo | a check of what changed |
| Two tabs that change at the same moment: the last one wins, as in all three of today | - |

## 6. What to take

- **6.x now: `bind` for `jods/html`**, with the rules for typing, numbers and `lazy`. I did not measure the four comforts apart, but I think this one saves the most
- **6.x now: give the checker to `jods/html`**, for wrong names of attributes, events and properties in templates
- **6.x now: a docs page "the browser does this"** with `<dialog>`, `commandfor`, popover and `:user-invalid`
- **7.0: draw after events and promises, plain data, and undo and saving from the JSON.** Works with JavaScript templates
- **7.0: the "forgotten draw()" message**, if data becomes plain
- **7.0, as an extra entry: `page()` for sites that start as HTML**, 2.8 kB. A better answer to #202 than a server renderer
- **Never: HTML first as the only way.** It saves no code, and components are weaker

## 7. The strongest arguments against it

1. The control run: JavaScript templates with the same comforts are a little shorter, in one language, with tsc and the editor for free
2. It does not grow. With 30 components the HTML file is a pile of `<template id>`, or there is a build step after all
3. It is one more dialect. `@click` looks like Vue and Alpine, but `@click="count++"` is an error here, and agents will write it

## 8. What I did not check

- If an agent writes it well without having seen it. All apps are mine, and I knew the tests
- Safari and Firefox. Real phones. Screen readers. Bigger apps than these three
- The control run has no error messages, so its size is a bit too good. Its speed is not measured
- All my files went through Prettier with 100 columns. Formatted like that, lit-html has 469 lines and jods 467, not 463 and 441. The slow 4G times are from a build that was 60 B smaller
