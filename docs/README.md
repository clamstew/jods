# Website

This website is built using [Docusaurus](https://docusaurus.io/), a modern static website generator.

### Installation

```
$ pnpm install
```

### Local Development

```
$ pnpm start
```

This command starts a local development server and opens up a browser window. Most changes are reflected live without having to restart the server.

### Build

```
$ pnpm build
```

This command generates static content into the `build` directory and can be served using any static contents hosting service.

Production builds also generate LLM-friendly indexes at the site root via [`docusaurus-plugin-llms`](https://www.npmjs.com/package/docusaurus-plugin-llms). Do not edit `llms.txt` / `llms-full.txt` by hand. They come from `pnpm docs:build` using `docs/scripts/public-api-summary.ts` plus the docs pages.

- `build/llms.txt` - title, summary, compact public API import map, and links to each docs page Markdown
- `build/llms-full.txt` - concatenated clean Markdown for all included docs

After deploy these are available at https://jods.run/llms.txt and https://jods.run/llms-full.txt.

### Browser tests

```
$ pnpm test:e2e
```

Builds the site in all languages and checks the phone menu in Chromium with Playwright (`docs/tests/`). The first time, run `pnpm playwright install chromium`.

### Deployment

Using SSH:

```
$ USE_SSH=true pnpm deploy
```

Not using SSH:

```
$ GIT_USER=<Your GitHub username> pnpm deploy
```

If you are using GitHub pages for hosting, this command is a convenient way to build the website and push to the `gh-pages` branch.

## Documentation Content

The documentation includes:

- Introduction to jods
- API Reference
- Examples
- Framework Integrations Guide
- Time-travel debugging
- Tutorials for basic usage
- Remix Integration Guide
- Maintainer's Guide
