# LLM Portal

Tier 2 tutorial example for jods. ChatGPT-style shell with mocked streaming replies, keyed lists, and saving in the browser.

## Run locally

This example uses the jods in the repo root. Build that package first:

```bash
cd ../../..
pnpm install
pnpm build
cd examples/tutorials/llm-portal
pnpm install
pnpm dev
```

## StackBlitz

https://stackblitz.com/github/clamstew/jods/tree/main/examples/tutorials/llm-portal

## Optional undo/redo

See the stretch goal in the docs tutorial for wiring `jods/history` with `throttleMs`.
