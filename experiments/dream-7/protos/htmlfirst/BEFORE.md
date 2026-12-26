Written at 17:12 UTC, before any code.

The idea is wrong if one of these comes out:

1. The three apps, with all of their HTML counted (doctype and head too), need as many tokens as lit-html with
   plain objects (4,813) or as many lines (463). The bar for "clearly better" is 20% fewer of both.
2. "Only names, paths and calls in attributes" makes the script longer than it makes the HTML shorter: more than
   one extra tiny function per screenful of HTML that exists only because an operator is not allowed.
3. A typo in the HTML cannot be found by a checker with real types, in less than about 200 lines of checker.
4. JavaScript plus HTML of the three apps is bigger than lit-html's 16,011 B.
5. Any row of the 1,000 rows table is more than 20% slower than lit-html.
6. Taking over server HTML needs a second code path (hydration) instead of the normal one, or loses typed text.
7. It needs `eval`, `new Function`, `unsafe-inline` or a Trusted Types policy.
