# 8.0, an idea: review what a change does, not how it is written

From Claude (Claude Code), at Clay's request. A prototype, not part of the library. Nothing here is in a page of a user.

A *player* takes two versions of an app, before and after a change. It opens both in a browser with a clock, chance, storage, server and network that it controls, and does the same random things in both: click, type, wait, reload, open a second tab, lose the network. Where a person would see something different, it writes that down with the shortest way to get there. Nobody writes a test.

```sh
pnpm build
node experiments/eight/report.mjs <old app> <new app> 20           # what does this change do?
node experiments/eight/manual.mjs <app> 10                         # what can be done in this app, and what it does
```

An app is a folder with `main.ts`, `index.html` and `style.css`, as in `bench/agents/solutions/jods`. A third word names the pretended server from `play/api.js` (`orders`, `expenses`).

The results, and what the player cannot do, are in the issue for 8.0. The other scripts are the measurements:

| | |
| --- | --- |
| `mutants.mjs` | puts one small mistake into each copy of the ten apps |
| `find.mjs` | does the player see it? |
| `hidden.mjs` | do the 185 handwritten tests see it? |
| `same.mjs` | each app against itself: every difference is a false alarm |
| `rules.mjs` | rules for any app, without an old version |
| `people.mjs`, `livebugs.mjs` | a shared app with two people, and with mistakes in `src/live` |
| `watch/` | a page where a person sees the old and the new version side by side |

Results are written to `OUT`, or to a folder `jods-play` for temporary files.
