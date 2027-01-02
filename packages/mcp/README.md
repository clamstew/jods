# jods-mcp

Local stdio [MCP](https://modelcontextprotocol.io/) server for coding agents that write [jods](https://github.com/clamstew/jods) apps.

It reads the installed `jods` TypeScript declarations and built `dist/` files, and returns concise structured answers. It is a separate package, so it is never part of your app.

## Install and run

From this repository:

```bash
pnpm install
pnpm build
cd packages/mcp
pnpm install
pnpm build
node dist/index.js
```

The process speaks MCP over stdio. Do not write logs to stdout.

## Editor and CLI setup

Cursor, Claude Desktop, and other MCP clients can launch the built binary.

```json
{
  "mcpServers": {
    "jods": {
      "command": "node",
      "args": ["/absolute/path/to/jods/packages/mcp/dist/index.js"]
    }
  }
}
```

It is not on npm yet, so run it from this repo as above.

Optional tool argument `projectDir` makes lookups read `projectDir/node_modules/jods`. When it is omitted, the server uses a local `node_modules/jods` install or the released jods that this package is tested with.

## Tools

| Tool | Purpose |
| --- | --- |
| `get_jods_example` | Working code for one job. Without a topic: a small app with a form, a list, saved state and undo |
| `recommend_jods_pattern` | Which part of jods to use for one kind of component, and the rules for it |
| `check_jods_usage` | Finds common mistakes in code |
| `plan_jods_setup` | Setup questions, or starter code for the answers |
| `get_jods_api` | Exact TypeScript declarations from the installed `dist/*.d.ts` |
| `estimate_bundle_size` | Gzipped sizes, in a production build and as unbundled files |
| `compare_migration_size` | Before/after gzip + LOC, jods sizes, optional versioned production baseline |

The server tells agents to start with the example app, and to run `check_jods_usage` before they finish. That first answer also settles what agents without help guessed wrong: the form of a component, import paths, reading a `computed`, the names for undo, and changing lists directly.

It recommends one way for each job:

- **Markup:** `jods/html`. `jods/h` only when size matters most, and plain `jods/element` for canvas or one line of text
- **Saved state:** `persist()` of `jods/live`
- **The same data for several people:** `persist()` and `sync()` of `jods/live`, and `serve()` on the server
- **Lists:** `key=${id}` on each row. One component per row only for busy lists of over 1,000 rows
- **Forms:** `@submit` on the form, without `preventDefault()`
- **Parts of a page:** a function that returns `` html`…` ``, and one object with a view for each page
- **Undo:** `history()`

jods is for the browser, so there is no setup for a server. The example `react-router` shows a route with a loader, an action and a form draft in a `store()`.

`estimate_bundle_size` gzips each published `dist/` file, including local ESM chunks. Those figures are unbundled estimates. The same response includes size-limit production numbers from [`bench/sizes.json`](../../bench/sizes.json). Those are smaller, because a bundler leaves out unused exports and joins the chunks.

`compare_migration_size` baselines are versioned minified+gzipped production bundles: React + Zustand 69.26 kB, React + Redux Toolkit 73.43 kB, Lit 5.83 kB, Preact + Signals 7.93 kB. They are not single-file `node_modules` gzip sizes.

## Resource

`jods://llms.txt` returns the repo `llms.txt` when `docs/static/llms.txt`, `llms.txt`, or `docs/build/llms.txt` is present. Tool responses do not duplicate full prose docs.

## Tests

```bash
cd packages/mcp
pnpm test
```

Root `jods` build must exist first (`pnpm build` at the repo root) so API and size tools can read `dist/`.

`run-examples.test.ts` type-checks and runs all code the server returns, with the released jods and with the one in this repo. Snippets that import an entry missing from the released package are checked only against `jods-repo` until the next release bumps `jods-latest`. `JODS_VERSION` and `SUBPATHS` come from the root `package.json` (`node scripts/write-version.mjs` and `node scripts/write-subpaths.mjs`, also run by `pnpm build`). `prepack` builds the server and refreshes the export names. After a release: `node scripts/use-release.mjs`.

That first answer, for the jods in this repo, is also `USAGE.md` in the `jods` package, for agents without this server. After you change it: `pnpm build && node scripts/write-page.mjs`. A test compares the two.
