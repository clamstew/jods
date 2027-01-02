# Move an app from React to jods

`<app>/react` is an app that people use. Make `<app>/jods` from it: the same app with jods 7 (`main.ts`, more files if you like; `style.css` is there already). For the people who use it nothing may change, and the server notices nothing either. Keep `id`, `class` and `data-testid`. Write it as somebody would who starts with jods today: short and readable, not a copy of how React does it.

The guide to jods is `node_modules/jods/USAGE.md`. Types are in `node_modules/jods/dist/*.d.ts`. `./check.sh <app>` checks the types.

Two parts:

1. Write the whole app from reading alone, and check its types. Do NOT use `./play.sh` yet. When you believe that it is finished and right, copy it: `cp -r <app>/jods <app>/first`.
2. Then `./play.sh <app>` plays both versions side by side for 20 seconds (or `./play.sh <app> 40`) and lists what a user would see differently, each with the steps to get there. Repair `<app>/jods` until nothing is listed that matters to a user. A difference can also be all right: then leave it and say why. Do not change `<app>/react`. Do not make the code ugly for a difference that no user would care about.

Work only in this folder (`port`), and only with your own app; do not open `.tool`, other apps or any other folder, and do not search the web. Keep commands under two minutes.

At the end write `<app>/REPORT.json`:
`{ "first_right": "what you were sure of before part 2, 0 to 100", "runs": how many times you ran play.sh, "found": [{ "what": "what a user would have noticed", "mine": true if it was a mistake in your version, "repaired": true or false, "why": "only if not repaired" }], "tool": "one or two sentences: what about the tool was wrong, unclear or missing" }`
Answer at the end only with "done".
