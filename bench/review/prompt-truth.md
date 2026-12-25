Several people have reviewed the web app in the folder {folder}. `TASK.md` there says what it does, the code is in `src/`. Below are points from their reviews. Read the code, and check each point.

These bugs are known already:

{bugs}

Give each point one of these words:

- `real`: it is true, you have checked it in the code, and a user would notice it or lose data. It does not have to be likely, but it must be possible in normal use of this page, and `TASK.md` or common sense must be against it
- `wrong`: it is not true, or no user would notice it, or it is only a matter of taste or a feature that the task does not ask for
- `known`: it is only another description of a bug that is known already

The points:

{points}

Answer only with JSON, with every number once: `{"verdicts": [{"point": 1, "verdict": "real", "why": "in one short sentence"}]}`
