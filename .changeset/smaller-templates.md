---
"jods": patch
---

`jods/html` is about 600 bytes smaller, and lists with 10,000 rows are drawn faster. The browser reads the HTML of a template now, so an entity next to a value is right too: `title="Tom &amp; ${name}"`. When code of a component fails while a list is drawn, the other rows stay.
