# `objects`: one note per object, a new core and a new undo

**Verdict: not the core of 7.0.** A critic with fresh eyes tried it against jods 5 in 53 small programs: [the whole report](../../critic/REPORT.md).

The idea: an element does not note which key it read, only which object. Undo keeps the changes, not copies. All else in the apps stays as with jods 5: the same three apps, not one changed line, 51 of 51 tests.

| | jods 5 | Prototype | A finished one |
| --- | ---: | ---: | ---: |
| Packing app, gzip | 14,155 B | 6,951 B | 9.4 to 11.5 kB |
| All three apps | 35,577 B | 20,536 B | 26 to 30 kB |

The last column: the critic built the missing parts and weighed each. The upper end is a guess.

**Why not**

1. **The idea itself saves 85 bytes.** With keys noted again, the packing app is only that much bigger. The prototype is small since parts are missing, and since its undo is simpler
2. **It breaks pages.** A clock in the same object resets text that somebody types. An example of our FAQ asks the server 186 times in a second. One `hover` key draws 200 notes
3. **It did not read the data that jods 5 saved.** That can be repaired

**What is worth taking**

- **The undo.** 1,253 instead of 3,347 B. An object in two places stays one, and a row in a variable still works after an undo. Can it work on today's core? See `reports/undo.md` when it is there
- **10,000 writes in a loop** with undo and saving: 19 ms, jods 5 needs 2,101 (27 with `batch()`)

**What it taught us:** the list of [object, key, value] in jods 5 looks heavy, but only that can know that a value is the same as before. 500 elements that read `count > 3` are drawn 5,000 times here, and 0 times with jods 5.
