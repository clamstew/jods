Someone has reviewed a small web app. Compare the review with this list of possible bugs. Some of them may be in the app, or none. You do not get the code, only the review. Some names of the code are replaced by `[name]`.

Possible bugs:

{bugs}

The review:

<review>
{answer}
</review>

Split the review into its points, one for each bug that it reports. Leave out sentences that report no bug, such as "everything else is fine". For each point, say which bug of the list it describes, or `null`:

- It must describe the same mistake: the same thing goes wrong for the same reason. Other words are fine
- The same symptom with another cause is `null`. The same place in the code with another mistake is `null`
- One point can only be one bug. If it clearly describes two of the list, make two points of it

Answer only with JSON: `{"points": [{"text": "the point in one sentence", "bug": "id or null"}]}`. Without points: `{"points": []}`
