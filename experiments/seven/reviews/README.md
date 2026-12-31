# What the reviewers of December 30 wrote

The programs behind https://github.com/clamstew/jods/issues/707. They are as their authors left them: tests here **fail** where a finding is not repaired yet.

- `src/__tests__/review/saving.test.ts`: `jods/persist` and `jods/live`, 13 findings, all failed on `cdb408eb2`
- `src/__tests__/review/adapters*.test.tsx`: React and Preact
- `src/__tests__/review/try1.test.ts`: a list in `html` without `.map()`
- `core/`, `saving/`, `drawing/`: programs for Node and Chromium. Some have paths of the machine they were written on
- `../compare/others/`: the same page with ten other libraries. `node run.mjs 11` installs, checks and measures them. So far there is only one round on a busy machine, so please do not quote numbers
