# One function: `app(name, state, draw)`

An object is one state for the page and is returned; a function gives each element its own. No class: 20 lines on jods' tracking.

- Correct (250 programs). Table app 8,544 B gzip: 1,549 B less than today, because `JodsElement` is gone.
- Fewest tokens for the board: 366 -> 338, and 16 -> 10 lines. Table 408 -> 372, and 22 -> 13 lines. No `this`, no `extends`, no import of a store.
- All five blind answers guessed a function `(name, draw)`; nobody wrote a class.
- Missing: props and attributes, shadow DOM and styles, connect and disconnect, waking up server HTML, the loop guard. JodsElement has those, and they are most of its 1.5 kB.
- Two kinds of state in one argument is easy to miss: with an object, two elements on the page show the same state.
