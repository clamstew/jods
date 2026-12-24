---
"jods": minor
---

The methods of a history work without the history in front: `const { undo, redo } = counterHistory` and `@click=${counterHistory.undo}`. Before, both threw an error. Read `canUndo`, `canRedo`, `entries` and `currentIndex` from the history itself, because a copy never changes.
