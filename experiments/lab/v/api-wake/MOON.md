# HTML that wakes up

`toString(html`...`)` in Node, `wake(root, draw)` in the page: it walks each template and the page side by side and takes the nodes over. On top of `api-own`.

- 250 random programs: the first page comes from a string, every node of it is the same node after waking up, then all changes are correct.
- Client +489 B gzip (table app 2,336 against 1,847). Server half 473 B, no DOM needed; 1,000 rows take about 8 ms in Node on a busy machine.
- The markers (`<!--[-->`, `<!--]-->`, `<!--,-->`) double the HTML of a table, 46 to 94 kB, but gzip hides it: 5,091 to 5,319 B.
- The benchmark table itself cannot wake up: the parser adds a <tbody> that the template does not have. Then it draws again, with a warning. Same for a <div> in a <p>.
- Text and attributes that differ (a clock, a language) are put right without a warning.
- What a user typed before the script came is lost: `.value` from the state replaces it.
- Missing: `.value` of a select or textarea in the first HTML (it is right after waking up), streams, components inside components, waking up only what is seen, any check in Node of unsafe HTML in <script> or <style>.
