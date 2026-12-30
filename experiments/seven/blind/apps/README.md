Nine apps for the same task ([`task.md`](../task.md)), each written by an agent that had never seen jods 7. Not changed since. All of them pass all 20 checks.

| | what they use | files to review | lines that are not empty | page |
| --- | --- | --- | --- | --- |
| `f1`, `f2` | only `ws` (and `express`) | 4 | 206, 208 | 2.7 kB, 2.4 kB |
| `f3` | Yjs | 3 | 191 | 27.0 kB |
| `j1`, `j2`, `j3` | jods 7 | 3 | 58, 57, 54 | 14.7 kB |
| `n1` | jods 7, the guide with `define(name, render)` and `jods/web` | 3 | 44 | 14.6 kB |
| `n2`, `n3` | the same, and `npx jods` | 1 | 30, 27 | 22.4 kB, without a build |

Files and lines without `package.json`. In #681, `j1` to `j3` have one line more, the one in it that builds the page. What came out: [#681](https://github.com/clamstew/jods/issues/681), [#703](https://github.com/clamstew/jods/issues/703).

```sh
pnpm build                                  # in the root of the repo
cd experiments/seven/blind/apps/j1
npm install && npm run build                # f1, f2, n2 and n3 have nothing to build
node ../../check.mjs .                      # 20 checks, about 90 seconds
node ../../random.mjs . 60                  # random programs
```

`n1` to `n3` start with `npm start`: put `START=npm` in front of the two checks.
