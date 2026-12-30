# An agent works in the app too

An experiment on top of [`npx jods`](../run) and [`draft()`](../draft). Nothing of it is decided.

```bash
npx jods todo-app.js --agents
claude mcp add --transport http todo-app http://localhost:3000/mcp
```

Then tell your agent: "Plan the party in my to-do list". What it wants to change shows up in every open page at once, and people say yes or no to each change:

![Three tasks. A panel in the corner says: An agent proposes. Milk becomes Oat milk, remove Call Ben, Rent a room is done, new: Buy a cake. Each with Yes and No](./page.png)

**The app has no line for it.** It is the same `todo-app.js` with 28 lines as before, and it does not know about agents.

Try it from this branch:

```bash
pnpm install && pnpm build
node bin/jods.mjs experiments/seven/run/todo-app.js --agents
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
| `code` | the code of the page |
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

- `src/__tests__/run/agents.test.ts`: 10 tests
- `node experiments/seven/agents/check.mjs`: two people in two browsers and an agent with the official MCP client. One of them types while the proposals come in. 22 checks, in Chromium, Firefox and WebKit
