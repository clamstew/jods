# Differential fuzzer

Runs random programs against two builds of jods and reports the first difference in what they do. Use it when changing `src/core`, `src/batch`, `src/json`, `src/history` or `src/element` without meaning to change behaviour.

```bash
pnpm fuzz                      # 60 seconds, this checkout against origin/main
pnpm fuzz 30 HEAD~1            # 30 seconds, against another commit
pnpm fuzz 60 origin/main 42    # the same programs again (seed 42)
pnpm fuzz 60 origin/main --loose
pnpm fuzz 60 --dev             # the published build against the development build
```

Exit code 0 means no difference, 1 a difference, 2 a setup error. On a difference it prints the smallest program it can find and writes a script that shows the difference on its own.

## Reading a difference

A difference is not always a bug: it can be the new build fixing one. The default is strict and also compares object identity and how often each computed runs. `--loose` ignores both.

## What it covers

Stores, nested objects and arrays, `setState`, `batch`, `computed`, subscribers of every style, `history` (with its new and old names mixed: `undo` and `back`, `redo` and `forward`), and when `JodsElement` renders and subscribes, with a stub DOM.

It does not cover what `JodsElement` puts in the DOM, `persist`, `sync`, `stream`, the framework bindings, `h`, `html`, `list`, or real timers.

`--dev` is for the hints in `src/index.dev.ts` and `src/element/hints.ts`: a development build may say more in the console, and do nothing else differently. It builds `dist` again.

`node scripts/fuzz/fuzz.mjs dist --oracle` looks for missed notifications and stale values in a single build. Check what it reports by hand before filing it.
