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
| two agents with jods 7 and this command | 1 | 27 and 30 |
| one agent with the same guide who wrote a server after all | 3 | 44 |
| three agents with jods 7, before there was the command | 3 | 54 to 58 |
| two agents without a library for it | 4 | 206 and 208 |
| one agent with Yjs | 3 | 191 |

(Without `package.json`. Lines that are not empty.) All nine pass the same 20 checks, and random programs for three people. They are in [`blind/apps`](../blind/apps). The three new agents needed 2 to 3½ minutes and 85,000 to 102,000 tokens, those with jods 7 before 5 to 13 minutes and 89,000 to 102,000 tokens. Three and three are few, and the guide had changed in more than one point.

## What it does

| in the app | what the command does |
| --- | --- |
| `todo-app.js` | gives a page with `<todo-app>` in it. An `index.html` and a `todo-app.css` next to it are used if they are there |
| `import … from "jods/web"` | the browser gets it from the installed package, in the development build, so mistakes are explained in the console |
| `import … from "./part.js"` | works. `.ts` too, with Node 22.13 or newer. All files that the page needs at once are named in the page, so they come together |
| `sync(trip, location.pathname)` | every address is the same page, so each has its own data: `/trip/vienna`, `/trip/rome`. A link is an invitation |
| `sync(list, "/live")` | there is a store for each address. It begins with what the first page brings, and is kept in `.jods/live.jsonl` |
| you save a file | the page loads again. What people did stays |

`--port`, `--host`, `--name` and `--data` are explained by `npx jods`. With `NODE_ENV=production` it gives the published build, does not watch the files, and the page opens without a network too: a service worker keeps what the page is made of. That needs `https` or `localhost`.

It has no dependencies: 5.9 kB more in the npm package, and nothing more in any app.

## What it does not do

- **Rules.** Everybody who can open the page can read and change everything. An app with rules (`canWrite`) or a sign-in has its own server, see the guide. The app itself stays the same.
- **Bundling.** A browser loads 11 files, 23 kB together. A bundler makes 14 kB of it. On a slow phone network (1.6 Mbit/s, 150 ms) the page is there after 1.0 s. That is fine for a team, not for a shop.
- **Many computers.** One process, one folder.

Only this computer can open the page, unless you say `--host` or `--name`. Pages of other websites are refused, also when they come with a name of their own. A browser gets only the files that the app names, in an `import`, a `fetch()`, a `src` or a `url()`, and what those files name. A `package.json`, a `server.js` or a `customers.json` in the same folder stays where it is. Names made of pieces, such as `"/img/" + id + ".svg"`, work for pictures, fonts and sounds.

## Checks

- `src/__tests__/run`: 26 tests. Messages in all sizes and cut at any place, `.ts`, `index.html`, a new start, other websites, files that nobody may read
- `node experiments/seven/run/offline.mjs`: the page opens while its server is off, after a reload, in a new tab, and at an address where nobody was before. In Chromium, Firefox and WebKit
- `START="$PWD/bin/jods.mjs todo-app.js --data DATA" node experiments/seven/blind/check.mjs experiments/seven/run`: the same 20 checks that the six agents' apps had to pass. 20 of 20 in Chromium, Firefox and WebKit
- `COMMAND="$PWD/bin/jods.mjs" MODULES=<folder> node experiments/seven/usage-test.mjs experiments/seven/run/USAGE.md`: the code of [the guide](./USAGE.md), with the command. Without `COMMAND` with a server of its own

## Open questions

1. Is it part of jods 7, a package of its own, or neither?
2. An agent has to know that it is there. [This guide](./USAGE.md) begins with it. Two of three agents used it, one wrote its own server with Express and `ws`.
3. Until 7.0 is on npm, `npx jods` says that there is no such command: 6.x has none.
