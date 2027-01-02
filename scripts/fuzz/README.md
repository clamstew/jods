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

Stores, nested objects and arrays, `Object.assign`, `batch`, `computed`, subscribers, `history` (with its new and old names mixed: `undo` and `back`, `redo` and `forward`), and when `JodsElement` renders and subscribes, with a stub DOM.

It does not cover what `JodsElement` puts in the DOM, `persist`, `sync`, `stream`, the framework bindings, `h`, `html`, `list`, or real timers.

`--dev` is for the hints in `src/index.dev.ts` and `src/element/hints.ts`: a development build may say more in the console, and do nothing else differently. It builds `dist` again.

`node scripts/fuzz/fuzz.mjs dist --oracle` looks for missed notifications and stale values in a single build. Check what it reports by hand before filing it.

Since 7.0 subscribers run a moment after the code. So the harness calls `flush()` before it looks, and compares nothing more once two subscribers answer each other for ever: jods stops them after 100 rounds, and then not all have heard of the last change.

Three smaller ones take a folder that has a `dist`, such as `.` or an unpacked version from npm:

- `node scripts/fuzz/json.mjs . 60`: `json()`, and what those who read it hear, against a slow and simple copy. It prints `{}` when nothing is wrong
- `node scripts/fuzz/undo.mjs . 60`: undo against plain copies of the whole state. Writes, `undo()`, `redo()`, `travelTo()`, `flush()` and `clear()` in one turn, in a `batch()` or not, with stores inside each other and a second history. It prints `{}` when nothing is wrong
- `node scripts/fuzz/readers.mjs . 60`: subscribers that come and go around stores inside stores, and computed values that lose their last reader. Each subscriber must always hold the newest value. It found a bug that was in 5.0.0 to 5.0.4 (#589), on average once in 65 programs
