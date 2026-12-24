Someone has reviewed the app in the folder {folder}. Compare the review with the list of known bugs. You can read the code there to check what the review says.

Known bugs:

{bugs}

The review:

<review>
{answer}
</review>

Sort every point of the review into one of three lists:

- `found`: it describes a known bug, with the right cause. Give the id of the bug. The right symptom with a wrong cause does not count
- `real`: it is not a known bug, but you have checked in the code that it is true and that a user would notice it. Give it in a few words
- `wrong`: it is not true, or no user would notice it. Give it in a few words

Answer only with JSON: `{"found": ["id"], "real": ["..."], "wrong": ["..."]}`
