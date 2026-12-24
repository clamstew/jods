# jods-mcp

Local stdio [MCP](https://modelcontextprotocol.io/) server for coding agents that write [jods](https://github.com/clamstew/jods) apps.

It reads the installed `jods` TypeScript declarations and built `dist/` files, returns concise structured answers, and adds **0 B** to every `jods` runtime entry.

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

CLI example:

```bash
npx jods-mcp
```

`npx jods-mcp` works after this package is published. Until then, point the client at `packages/mcp/dist/index.js`.

Optional tool argument `projectDir` makes lookups read `projectDir/node_modules/jods`. When it is omitted, the server uses a local `node_modules/jods` install or this repo's built `dist/`.

## Tools

| Tool | Purpose |
| --- | --- |
| `get_jods_api` | Exact TypeScript exports from `dist/*.d.ts` |
| `get_jods_example` | Short jods@3.4.0 examples |
| `recommend_jods_pattern` | Role-based helper choice, bundle impact, and what costs least at run time |
| `plan_jods_setup` | Setup questions, imports, gzip budget, starter snippet |
| `check_jods_usage` | Structured snippet findings |
| `estimate_bundle_size` | Unbundled `dist/` gzip estimates plus size-limit production figures |
| `compare_migration_size` | Before/after gzip + LOC, jods sizes, optional versioned production baseline |

Agent rendering precedence:

1. `jods/h` for chrome, layout, and retained hot paths
2. `jods/html` for inspectors, modals, and forms that must keep focus
3. plain `jods/element` for tiny leaves or canvas/SVG work

`JodsElement.render()` auto-tracks store reads in jods@3.4.0. Prefer `ClassName.define("...")` after the class body. If you register inside the class, place `static { this.define("..."); }` after `static props` and `static shadow`. Treat `static props` array/object defaults as read-only. Opt in with `static hydrate = true` to keep existing Light DOM or open Declarative Shadow DOM until the first update; pair open DSD with `static shadow = true` (development warns if an open `shadowRoot` exists without it).

`estimate_bundle_size` gzips each published `dist/` file, including local ESM chunks. Those figures are unbundled estimates. The same response includes size-limit production numbers: `{ store }` is 4.87 kB and the full main entry is 6.67 kB. The unbundled jods main entry is larger (about 11.57 kB) because unused exports and separate chunks remain.

`compare_migration_size` baselines are versioned minified+gzipped production bundles: React + Zustand 69.26 kB, React + Redux Toolkit 73.43 kB, Lit 5.83 kB, Preact + Signals 7.93 kB. They are not single-file `node_modules` gzip sizes.

## Resource

`jods://llms.txt` returns the repo `llms.txt` when `docs/static/llms.txt`, `llms.txt`, or `docs/build/llms.txt` is present. Tool responses do not duplicate full prose docs.

## Tests

```bash
cd packages/mcp
pnpm test
```

Root `jods` build must exist first (`pnpm build` at the repo root) so API and size tools can read `dist/`.
