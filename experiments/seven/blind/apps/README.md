Six apps for the same task ([`task.md`](../task.md)), each written by an agent that had never seen jods 7. Not changed since. `j1` to `j3` use jods 7, `f1` and `f2` only `ws` (and `express`), `f3` uses Yjs. What came out: [#681](https://github.com/clamstew/jods/issues/681).

```sh
pnpm build                                  # in the root of the repo
cd experiments/seven/blind/apps/j1
npm install && npm run build                # f1 and f2 have nothing to build
node ../../check.mjs .                      # 20 checks, about 90 seconds
node ../../random.mjs . 60                  # random programs
```
