# Kitchen timers

Build a page with timers for cooking, several at the same time.

**Start a timer.** A form has a field for the name and one for the minutes. The button and the Enter key both start the timer and put it at the end of the list. A timer needs a name that is not blank and more than 0 minutes, and half minutes such as 0.5 are fine. Otherwise nothing is started. After starting, both fields are empty.

**The list.** Each timer has:

- its name, in a text field that can be changed at any time, also while the timer runs
- the time that is left, as minutes and seconds: `12:05`, `0:09`
- a button that says "Pause" while the timer runs and "Resume" while it is paused. Resuming goes on from where it stopped
- an "Up" and a "Down" button that move it by one place
- a "Remove" button

At 0:00 the timer stops, shows "Done", and stays in the list. It has no "Pause" button any more.

**What is next.** Above the list, one line names the running timer that ends first and its time, for example `Next: Eggs in 2:30`. When no timer runs, it says `Nothing is running`.

**Take back a remove.** After removing a timer, the page offers to undo that for 5 seconds. Undo puts the timer back in its old place, as if it had never been away: if it was running, its time went on. Only the last removed timer can be brought back.

**Saving.** The timers are kept in `localStorage`, with their order. After a reload, or after the page was closed for a while, a running timer shows the time that is really left, and a paused one stays where it was. When the storage is full, the page works as always, only without saving. When what was saved is damaged and cannot be used, the page starts without it and saves again.

The time on the page is always the real time left.

## Names for the elements

Give the elements these `data-testid` attributes:

| `data-testid` | Element |
| --- | --- |
| `new-name`, `new-minutes` | Fields of the form, both `<input>` |
| `start` | Button of the form |
| `next` | The line with the next timer |
| `timer` | One timer in the list, around the elements below |
| `name` | Its name, an `<input>` |
| `time-left` | Its time, only the time as text |
| `pause` | Its "Pause" or "Resume" button |
| `done` | "Done", only there when the timer is done |
| `up`, `down`, `remove` | Its buttons |
| `undo-remove` | Button that brings the removed timer back. Only there while that is possible |
