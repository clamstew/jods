# A shared app in one file

An experiment on top of 7.0. Nothing of it is decided.

```bash
npx jods todo-app.js
```

This opens a page with `<todo-app>`. There is no other file: no `index.html`, no server code, no `package.json`, no build. `todo-app.js` in this folder is a to-do list that several people share, on several devices, with undo. It also works offline and after a reload.

Try it from this branch:

```bash
pnpm install && pnpm build
node bin/jods.mjs experiments/seven/run/todo-app.js          # open it in two windows
node bin/jods.mjs experiments/seven/run/todo-app.js --host   # and on a phone in the same network
```

## Why

In the test with six agents, those with jods 7 wrote a quarter of the code of the others. But only two thirds of their lines were the app. The rest is the same in every app: a server with Express and `ws`, an `index.html`, a build, a `package.json`.

| the same shared to-do list | files | lines |
| --- | --- | --- |
| one file, with this command | 1 | 28 |
| three agents with jods 7 | 4 | 55 to 59 |
| three agents without jods | 4 to 6 | 191 to 208 |

(Lines that are not empty. The three without jods wrote the sharing, the saving and the undo themselves.)

## What it does

| in the app | what the command does |
| --- | --- |
| `todo-app.js` | gives a page with `<todo-app>` in it. An `index.html` and a `todo-app.css` next to it are used if they are there |
| `import … from "jods/web"` | the browser gets it from the installed package, in the development build, so mistakes are explained in the console |
| `import … from "./part.js"` | works. `.ts` too, with Node 22.13 or newer |
| `sync(list, "/live")` | there is a store for each address. It begins with what the first page brings, and is kept in `.jods/live.jsonl` |
| you save a file | the page loads again. What people did stays |

`--port`, `--host`, `--name` and `--data` are explained by `npx jods`. With `NODE_ENV=production` it gives the published build and does not watch the files.

It has no dependencies: 5 kB more in the npm package, and nothing more in any app.

## What it does not do

- **Rules.** Everybody who can open the page can read and change everything. An app with rules (`canWrite`) or a sign-in has its own server, see the guide. The app itself stays the same.
- **Bundling.** A browser loads 11 files, 22.4 kB together. A bundler makes 14 kB of it. That is fine for a team, not for a shop.
- **Many computers.** One process, one folder.

Only this computer can open the page, unless you say `--host` or `--name`. Pages of other websites are refused, also when they come with a name of their own. Files that begin with a dot are not given to anybody.

## Checks

- `src/__tests__/run`: 22 tests. Messages in all sizes and cut at any place, `.ts`, `index.html`, a new start, other websites, files that nobody may read
- `START="$PWD/bin/jods.mjs todo-app.js --data DATA" node experiments/seven/blind/check.mjs experiments/seven/run`: the same 20 checks that the six agents' apps had to pass. 20 of 20 in Chromium, Firefox and WebKit
- `COMMAND="$PWD/bin/jods.mjs" MODULES=<folder> node experiments/seven/usage-test.mjs experiments/seven/run/USAGE.md`: the code of [the guide](./USAGE.md), with the command. Without `COMMAND` with a server of its own

## Open questions

1. Is it part of jods 7, a package of its own, or neither?
2. An agent has to know that it is there. [This guide](./USAGE.md) begins with it. We have not measured yet whether agents are faster with it.
3. Until 7.0 is on npm, `npx jods` says that there is no such command: 6.x has none.
