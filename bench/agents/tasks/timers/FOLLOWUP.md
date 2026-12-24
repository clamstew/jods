# Changes to the kitchen timers

The page in this folder works. Please add three things:

**One more minute.** Each timer gets a button that adds one minute. A running timer keeps running, a paused one stays paused, and one that is done starts again with 1:00.

**Pause all.** One button pauses all timers that are running and then says "Resume all". That starts again exactly those timers, not the ones that were paused before. If one of them was resumed, removed or got done in the meantime, it is left alone. When no timer is running and there is nothing to resume, the button is disabled. It works after a reload too.

**Sort.** One button sorts the list once by time left, shortest first. Timers that are done come first. Paused timers count with the time they show. After that, "Up" and "Down" work as before, and new timers still go to the end.

Everything else stays as it is, including the `data-testid` attributes. The new ones are:

| `data-testid` | Element |
| --- | --- |
| `plus` | Button in each timer that adds one minute |
| `pause-all` | Button that says "Pause all" or "Resume all" |
| `sort` | Button that sorts the list |
