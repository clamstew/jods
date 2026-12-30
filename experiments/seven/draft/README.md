# A draft: an agent proposes, a person accepts

**A trial, not part of 7.0 yet.** The idea came from a second model that was asked for radical ideas. It built a first version on top of `jods/live`. This is the second one: it needs only the store. The code is [`src/draft/index.ts`](../../../src/draft/index.ts), about 140 lines. There is no entry for it in the package yet.

```js
import { draft } from "jods/draft";

const plan = draft(board);

plan.store.tasks[0].text = "Shop for Friday"; // change it like any other data. Nobody sees it
plan.changes; // [{ path: ["tasks", "a", "text"], kind: "set", was: "Shop", is: "Shop for Friday" }]
plan.accept(plan.changes[0]); // it is in the board now, as one undo step
plan.reject(); // all the others are gone
```

An agent does not need to know anything about it. It gets the whole list and gives the whole list back, and only what it changed waits for a yes:

```js
const asked = json(plan.store);
const answer = await askTheModel(`Plan a dinner for Friday. Answer with this JSON, changed: ${JSON.stringify(asked)}`);
plan.propose(JSON.parse(answer), asked);
```

An agent needs some seconds. What somebody types in this time stays, because `propose()` compares the answer with what the agent was asked, not with what is there now.

It is good for more than agents: a form with Save and Cancel is `const form = draft(task)`, then `form.accept()` or `form.reject()`.

## What it does

| | |
| --- | --- |
| `plan.store` | A copy of the store. What others change in the board shows up here at once |
| `plan.changes` | What is different: `path`, `kind` ("add", "remove", "set", "order"), `was` and `is`. `render()` can read it. It is plain data, so it can also be sent to somebody |
| `plan.propose(answer, asked)` | Takes over what an agent changed in a copy. What others changed since then stays. Without `asked`: the draft is the answer |
| `plan.accept(change)`, `plan.reject(change)` | One of them. Without an argument: all |
| `plan.end()` | The draft does not follow the board any more |

- **Somebody changes the same text in the board while a proposal waits:** the proposal stays, and `was` says what is in the board now. So nothing that you type into a form goes away
- **Somebody deletes the row:** its proposals are gone
- **A list that was sorted** is one change, not one for each row
- **Rows are known by their `id`.** A list without ids is one change as a whole
- **Undo** in the board takes back what was accepted. `history(plan.store)` is undo inside of the draft

`computed()` keys read the store that they were written for. If the draft needs them, make a second store with them and give it along: `draft(board, makeBoard())`. A `get` comes along by itself.

**After a reload** the proposals are still there with one line, because a draft is a store like any other: `persist(plan.store, "plan", sessionStorage)`. What others changed in the board in between shows up as a proposal then.

## Try it

[`page/`](./page) is a plan for an evening. What Claude proposes stands in it in blue pencil, until you say yes. `node make.mjs` in there, then `npx vite experiments/seven/draft/page` in the root. Inside of claude.ai it can ask a real Claude, elsewhere a stand-in answers three wishes. `node test.mjs` clicks through it: 26 checks, with somebody who goes on typing while Claude is thinking.

## With an agent on the server

The proposals are rows of the shared store, and the answer of the person comes back in them:

```js
const plan = draft(board);
const show = () => void (board.proposals = plan.changes.map(change => ({ ...change, id: change.kind + change.path })));

onUpdate(board, () => {
  const answered = board.proposals.filter(p => p.answer !== undefined);
  for (const p of answered) plan[p.answer ? "accept" : "reject"](p);
  if (answered.length) show();
});
```

The agent changes `plan.store`, then the server calls `show()`. A page writes `proposal.answer = true`. `canWrite` of `serve()` allows a page only that. A test runs this with a server and a page.

## Is it worth it?

The same small app twice, once with `draft()` and once by hand: `node check.mjs` builds both, and clicks through them in Chromium.

| | With a draft | By hand |
| --- | --- | --- |
| Lines to review | 34 | 72 |
| All JavaScript, gzip | 7,900 B | 7,531 B |

`draft()` adds 1.5 kB to a page, or 0.9 kB if the page also saves with `jods/persist`. The two share the code that brings changes together.

**Speed:** with 1,000 rows, a change in the board costs 2.7 ms more while a draft is open, and reading the changes 2.1 ms. With 10,000 rows 35 and 31 ms. It compares everything each time. That is simple, and the first thing to improve.

**How sure:** 27 tests, one for each sentence above. And random programs: a board and its draft are changed, together or one of them, changes are accepted or rejected one by one, and after each step the test works out what has to be there. 60,000 programs, none wrong. 32 deliberate mistakes in the code were all noticed.

## Known limits

- If both have changed the same text, `undo()` *inside of the draft* gives back what the draft had before, not what the board has now. It shows up as a proposal then
- A draft lives in one page or one process. Two open tabs have two drafts
- What was accepted counts as done by the person who accepted it
- Only tried in Chromium and Node

## Questions for Clay

1. Is this part of 7.0, a later version, or only an example?
2. If yes: is `draft` the right word? Others are `proposal`, `plan`, `copy`
