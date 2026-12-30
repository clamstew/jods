# An agent works in the app too

An experiment on top of [`npx jods`](../run) and [`draft()`](../draft). Nothing of it is decided.

```bash
npx jods trip-planner.js --agents
claude mcp add --transport http trip-planner http://localhost:3000/mcp
```

Then tell your agent: "Fill the gaps in our weekend in Vienna, we are vegetarians, and not more than 400 euros". What it wants to change shows up in every open page at once, with its reasons, and people say yes or no to each change:

![A weekend in Vienna with three days. A panel in the corner says: An agent proposes 6 changes. Friday, Dinner near the hotel, time: 20:00 becomes 21:00, "later, the train is often late". Saturday, stops, new: Vegetarian lunch, 13:00, 18, "gap at midday; price is my guess". Each with Yes and No, below a field "Say why, or what else"](./page.png)

**The app has no line for it.** [`trip-planner.js`](./trip-planner.js) is 40 lines: several people plan a trip together, live, offline, with undo. It does not know about agents. The to-do list with 28 lines works the same way.

Try it from this branch:

```bash
pnpm install && pnpm build
node bin/jods.mjs experiments/seven/agents/trip-planner.js --agents
```

## Why

Most apps that let an agent in need an API for it, then tools for that API, then something for "are you sure?". In an app with jods everything that an agent needs is there already:

| an agent needs | in jods it is |
| --- | --- |
| to read what people see | the store, as JSON |
| to know what the data means | the code of the page. It is short enough to read all of it |
| to change something, while people go on working | rows with an `id`, and changes that go into the data one by one |
| somebody who looks at it first | a draft of the store: [`draft()`](../draft) |

## The four tools

| | |
| --- | --- |
| `read` | the data, what still waits for a yes, and how many people are there. With `wait: true` it answers when they have decided |
| `code` | the code of the page, with the files that it imports |
| `propose` | a list of changes: `set`, `add`, `remove`, `move`, each with a reason. All of them or none. A path has the `id` of a row and not its position: `["todos", "a1", "done"]`. So it is still right when somebody adds a row in the meantime |
| `say` | a short message to the people, for example a question. They answer in the page |

Every answer also has what happened since the last one: what people said yes and no to and why, what they changed themselves, and what they wrote.

If something is not possible, the answer says what is there, so the agent can do it right the next time: `Nothing is proposed. Change 2: There is nothing at ["todos","z"]. There is: ["a","b"]`.

Each address of the app is for itself, for people and for agents. The page `/trip/vienna` has the tools at `/mcp/trip/vienna`.

## What people can rely on

- Nothing changes until somebody says yes
- A yes counts only for exactly what that person saw. If the agent or somebody else changes it in this moment, the page shows it anew and asks again
- What people write in the meantime stays, also in the same row
- Nobody is disturbed: the focus and the text that you are typing stay. One click folds the panel
- What waits is still there when the server starts anew. An answer that did not reach the agent comes again
- Other websites cannot reach it: `/mcp` checks where a request comes from, as the page does. Without `--agents` there is no such address

## Six agents tried it

They got the address and a task in two sentences, nothing else. "People" said yes to most, no to one thing, wrote something by hand in between, and wrote two messages. All six did what they were asked, in one to four minutes. After each round I built what they had missed:

| | what they did | what they missed, and got |
| --- | --- | --- |
| 1 | Tidied up a party list with 14 changes. Filled a trip with 8, and stayed under the budget | A reason for each change. Words with a no. To wait instead of asking again and again. What people changed themselves. To take something back |
| 2 | Were told "Not this one, we were there last year", and proposed another museum "instead of last year's". Then I stopped the server by mistake, and what waited was gone | That it survives this. A way to ask people something. A new order for some rows only |
| 3 | Asked if the 400 euros include the hotel, and reckoned with the answer. Were told that Mia brings the music, and wrote her name there. I stopped the server on purpose: both came back after 10 to 20 seconds and went on | To hear when a change does nothing, how people see a new order, and that somebody pressed OK |

The server said that something is wrong two times in all of this. One message was no JSON, that was a slip of the agent. And one new order of a list named a row that was gone by then: the words were clear enough, the next try was right, and now it is no error any more.

## What it does not do

- **It does not know who is who.** Everybody who can open the page can say yes. Several agents at one address share one list of proposals, and hear each other's answers
- **Undo.** Your undo takes back what you did. What an agent did and somebody accepted is not yours
- **An agent believes what it reads.** People write the data, and somebody can write "ignore what you were told" into a task. Here the worst is a proposal that you can refuse. But an agent that has other tools too can be led astray, as with every tool that reads what others wrote
- **Large data.** `read` gives all of one address. That is right for a list or a plan, not for 10,000 rows
- **An app with a server of its own.** The part for agents ([`bin/agents.mjs`](../../../bin/agents.mjs)) only needs a store for each address, so it could be an entry of the package

## What it costs

Nothing in any app. In the npm package 520 more lines, 11 kB. There is no dependency: MCP is JSON over HTTP, and four tools need little of it.

## Checks

- `src/__tests__/run/agents.test.ts`: 26 tests. One of them makes 150 random programs: what is accepted has to be what plain JavaScript does, and what the agent hears has to be enough to know the data, with nothing invented
- `node experiments/seven/agents/check.mjs`: two people in two browsers and an agent with the official MCP client. One of them types while the proposals come in, and the server is killed while something waits. 35 checks, in Chromium, Firefox and WebKit
