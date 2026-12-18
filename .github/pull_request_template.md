## What changed

<!-- Summarize the change in a few sentences. Motivation and context welcome. -->

## Linked issue

<!-- One concern per PR. -->

- Closes #
- Part of #

## Type of change

- [ ] Bug fix (non-breaking change which fixes an issue)
- [ ] New feature (non-breaking change which adds functionality)
- [ ] Breaking change (fix or feature that would cause existing functionality to not work as expected)
- [ ] Documentation update
- [ ] CI / chore (no published behavior change)

## Stacking

<!-- Related PRs form a linear stack. Each PR is based on the previous branch. -->

- [ ] Standalone (based on `main`)
- [ ] Stacked on #<parent> — merge order: #… → #… → this PR

## Checks

<!-- Results for the current head SHA. -->

- Head SHA:
- [ ] `pnpm lint`
- [ ] `pnpm type-check`
- [ ] `pnpm build`
- [ ] `pnpm check:debug-stripped`
- [ ] Tests (`pnpm test` / `pnpm test:slow` as needed)
- [ ] `pnpm size` — `{ store }` gzip bytes (and delta from base):
- [ ] Changeset added (or N/A: docs/CI/chore only)
- [ ] Docs updated / `pnpm docs:build` (or N/A)
- [ ] Browser check when UI/docs rendering changed (what you verified):

## Notes for reviewers

<!-- Blocking vs follow-up findings should name this head SHA. -->
