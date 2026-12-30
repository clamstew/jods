# An agent works in the app too

An experiment on top of [`npx jods`](../run) and [`draft()`](../draft). Nothing of it is decided.

```bash
npx jods trip-planner.js --agents
claude mcp add --transport http trip-planner http://localhost:3000/mcp
```

Then tell your agent: "Fill the gaps in our weekend in Vienna, but stay under 400 euros". What it wants to change shows up in every open page at once, and people say yes or no to each change:

![A weekend in Vienna with three days. A panel in the corner says: An agent proposes. Friday, Dinner near the hotel, cost: 25 becomes 20. Saturday, stops, new: Lunch at Naschmarkt. Sunday, stops, new: Prater. Each with Yes and No](./page.png)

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

## The three tools

| | |
| --- | --- |
| `read` | the data, what still waits for a yes, and what people said to the last proposals |
| `code` | the code of the page, with the files next to it that it imports |
| `propose` | a list of changes: `set`, `add`, `remove`, `move`. All of them or none. A path has the `id` of a row and not its position: `["todos", "a1", "done"]`. So it is still right when somebody adds a row in the meantime |

If something is not possible, the answer says what is there, so the agent can do it right the next time: `Nothing is proposed. Change 2: There is nothing at ["todos","z"]. There is: ["a","b"]`.

## What people can rely on

- Nothing changes until somebody says yes
- A yes counts only for exactly what that person saw. If the agent or somebody else changes it in this moment, the page shows it anew and asks again
- What people write in the meantime stays, also in the same row
- Nobody is disturbed: the focus and the text that you are typing stay
- Other websites cannot reach it: `/mcp` checks where a request comes from, as the page does. Without `--agents` there is no such address

## What it does not do

- **It does not know who is who.** All agents share one list of proposals, and everybody who can open the page can say yes
- **Undo.** Your undo takes back what you did. What an agent did and somebody accepted is not yours
- **An agent believes what it reads.** People write the data, and somebody can write "ignore what you were told" into a task. Here the worst is a proposal that you can refuse. But an agent that has other tools too can be led astray, as with every tool that reads what others wrote
- **An app with a server of its own.** The part for agents ([`bin/agents.mjs`](../../../bin/agents.mjs)) only needs a store for each address, so it could be an entry of the package

## What it costs

Nothing in any app. In the npm package 270 more lines, 6 kB. There is no dependency: MCP is JSON over HTTP, and three tools need little of it.

## Checks

- `src/__tests__/run/agents.test.ts`: 12 tests. One of them makes 150 random programs: what is accepted has to be what plain JavaScript does
- `node experiments/seven/agents/check.mjs`: two people in two browsers and an agent with the official MCP client. One of them types while the proposals come in. 22 checks, in Chromium, Firefox and WebKit
