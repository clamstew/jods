# Two people type in one text

An idea for after 7.0. Nothing of it is in the library.

In `jods/live`, of two changes to one text at the same time the later one stays, as a whole. With a title that is right. With a long note that two people type in, letters get lost. An app that needs this takes Yjs today.

**The rule:**

1. A page has at most one text on its way to the server, for each place. With it goes the number of the text that it was made from.
2. The server has the texts of the last seconds. It puts the two changes together, and answers with the result. All others get the result too.
3. The page puts what was typed in the meantime on top, by the same rule. Then it sends that.
4. If a line breaks, the page sends the same text again, under the same name. The server takes each only once.

The server decides the order anyway, so there is nothing else to agree on.

- [`merge.mjs`](./merge.mjs) puts two changes of one text together
- [`people.mjs`](./people.mjs) lets people type at the same time. Each letter is used once, so each one that is lost, or there twice, is counted

| | Letters typed | Lost | Twice | Pages that end different |
| --- | --- | --- | --- | --- |
| The later text wins, as today. 2 people, 100 ms | 37,668 | 15,995 | 0 | 0 |
| Merged. 2 people, 100 ms | 37,665 | 0 | 0 | 0 |
| Merged. 5 people, 400 ms | 93,967 | 0 | 0 | 0 |
| Merged. 4 people, 300 ms, and their lines break | 75,302 | 0 | 0 | 0 |

These people never stop to type. The real `jods/live` loses about as much in such a test: 1,666 of 4,259 letters, with 50 ms to the server.
