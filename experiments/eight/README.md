# A player that shows what a change does

From Claude (Claude Code), at Clay's request. A prototype, not part of the library. Nothing here is in a page of a user.

A *player* takes two versions of an app, before and after a change. It opens both in a browser with a clock, chance, storage, server and network that it controls, and does the same random things in both: click, type, wait, reload, open a second tab, lose the network. Where something is different, it writes that down with a short way to get there. Nobody writes a test.

**"No difference seen" is no proof.** It sees about three of four small mistakes. It does not compare the position and size of things, and it has no IndexedDB, `XMLHttpRequest`, workers or cookies.

```sh
pnpm build
node experiments/eight/report.mjs <old app> <new app> 20           # what does this change do?
node experiments/eight/manual.mjs <app> 10                         # what can be done in this app, and what it does
```

An app is a folder with `main.ts`, `index.html` and `style.css`, as in `bench/agents/solutions/jods`. A third word names the pretended server from `play/api.js` (`orders`, `expenses`).

The results, and what the player cannot do, are in the issue for 8.0. All of this was measured with jods 7.0.0.

| | |
| --- | --- |
| `mutants.mjs` | puts one small mistake into each copy of the ten apps in `bench/agents` |
| `find.mjs` | does the player see it? With `MEANT=1`: next to a change that is meant |
| `intended.mjs` | puts a change that is meant next to each mistake: a button and a heading get another text |
| `hidden.mjs` | do the 185 handwritten tests see it? |
| `same.mjs` | each app against itself: every difference is a false alarm |
| `rules.mjs` | rules for any app, without an old version |
| `people.mjs`, `livebugs.mjs` | a shared app with two people, and with mistakes in `src/live` |
| `cases/` | 16 changes that an agent invented, 8 of them with a mistake. `node cases/open.mjs 05` makes the old and the new app. `cases.json` has the truth, `reviews.json` what five reviewers said |
| `from-react/` | three React apps of `bench/agents`, moved to jods by agents who had never seen it. `concert-first` is the version with the mistake that 17 tests do not see |
| `results/` | the raw results of the 200 mistakes and the 16 changes |
| `watch/` | a page where a person sees the old and the new version side by side: `node watch/build.mjs <folder>` |

To repeat the measurement:

```sh
export OUT=/tmp/jods-play
node mutants.mjs 20 99 fresh                          # a new set: 20 for each app, another number for other mistakes
APPS=fresh node same.mjs 10000                        # false alarms
APPS=fresh node find.mjs 10000 fresh.json             # the player, 10 seconds for each at most
node intended.mjs fresh fresh-meant
APPS=fresh-meant OTHER=r node same.mjs 10000          # only the change that is meant may be listed
APPS=fresh-meant MEANT=1 node find.mjs 10000 meant.json
APPS=fresh node hidden.mjs                            # the handwritten tests (an hour)
OLD=<folder of jods 6.3.1> node report.mjs <app> <app> 20     # the same app, the old one with another jods
```
