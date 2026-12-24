# Security

## Which versions are safe

| Version | Status |
| --- | --- |
| 4.x | Gets fixes |
| 3.4 and older | Do not use with `sync` or `persist`. See [#340](https://github.com/clamstew/jods/issues/340) |

## Report a problem

Please do not open a public issue for a security problem. Use **Security → Report a vulnerability** on [GitHub](https://github.com/clamstew/jods/security).

Say which version you use, what an attacker can do, and the smallest code that shows it. We will reply there.

## What counts

- jods sends or saves data that you told it to keep private
- jods accepts changes that you told it to refuse
- One user's data reaches another user, for example during server rendering
- Data from the network can run code or change built-in objects

## For maintainers

What to do when a published version is dangerous: [#340](https://github.com/clamstew/jods/issues/340).
