# The third review, December 31, evening

The programs behind the part "Third review" of https://github.com/clamstew/jods/issues/707, as their authors left them. Many have paths of the machine they were written on: put your own folder in. The repairs are on `claude/seven`, with tests in `src/__tests__/review/`.

- `repairs/`: the repairs of that day. `frozen-undo.mjs <folder with dist> [seconds] [first]`: frozen data, undo and saving, next to a plain model. `places.mjs <jods.mjs> [seconds] [first]`: objects that move, are kept by the app and come back, in two tabs and after a reload (`jods.mjs`: see `../random/bundle.mjs`)
- `drawing/`: React (`rand.mjs`), HTML from a server (`hyd.mjs`, `comp.mjs`, `old-order.mjs`, `stream.mjs`), properties that the browser writes in its own way (`inner.mjs`, `frame.mjs`)
- `app/`: a planning board for a team in `board/`, built from the docs alone. `node build.mjs dev`, then `node drive.mjs <seed> 20 14 <port> [kill]`: two people and a second tab at random in Chromium
- **Open: `app/undo-in-gone.test.ts`** shows what one press of Undo does when somebody else has deleted what you worked in, `app/undo-in-gone.diff` is one possible change. It breaks two lines of `../random/by-hand.mjs`, which say today's behaviour is meant. Somebody has to decide what people expect
- `cross-check/`: two of them looked at each other's repairs. `ident.mjs` and `steps6.mjs` show what is different for apps with #711, `undo6.diff` is an optional repair for 6.x (its speed is not measured), `big.test.ts` measures lists of 10,000 rows with `jods/live`
