# Yjs + Jods

> Share a board with Yjs CRDTs, and let Jods project and render it

[`jods/live`](https://jods.run/guides/save-and-share.md) keeps the changes of everybody, but a text is one value: when two people edit the same text at the same moment, the later one stays as a whole. If they write one text together, let [Yjs](https://docs.yjs.dev) hold the shared CRDT data and let Jods project and render it.

## 🛠️ Install

```bash
npm install jods yjs lib0
```

## 🏆 Golden rule

Write every shared change to Yjs, never directly to the Jods store. Do not use `sync()` of `jods/live` or `jods/history` on the same shared data (use `Y.UndoManager` instead).

## 🧪 Store + Yjs

```ts
// stores/board.ts
import { store } from "jods";
import { simpleDiffString } from "lib0/diff";
import * as Y from "yjs";

export const ydoc = new Y.Doc();
const cards = ydoc.getMap<Y.Map<unknown>>("cards");
export const history = new Y.UndoManager(cards);

export const board = store<{ cards: Record<string, { title?: string; order?: number }> }>({
  cards: {},
});

cards.observeDeep(() => {
  board.cards = cards.toJSON() as Record<string, { title?: string; order?: number }>;
});

export const add = (title: string) =>
  cards.set(
    crypto.randomUUID(),
    new Y.Map<unknown>([
      ["title", new Y.Text(title)],
      ["order", Date.now()],
    ]),
  );

export const move = (id: string, order: number) => cards.get(id)?.set("order", order);
export const removeCard = (id: string) => cards.delete(id);

export function rename(id: string, title: string) {
  const text = cards.get(id)?.get("title") as Y.Text | undefined;
  if (!text) return;
  const { index, remove, insert } = simpleDiffString(text.toString(), title);
  ydoc.transact(() => {
    text.delete(index, remove);
    text.insert(index, insert);
  });
}
```

## 🧱 Component

Lead with `jods/html`. Keep the class in its own file, import the store explicitly, and call `define` after the class body:

```ts
// board-list.ts
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { board, rename } from "./stores/board";

class BoardList extends JodsElement {
  render() {
    const rows = Object.entries(board.cards).sort(
      ([idA, a], [idB, b]) =>
        ((a.order ?? 0) - (b.order ?? 0)) || idA.localeCompare(idB),
    );

    return html`
      <ul>
        ${rows.map(
          ([id, card]) => html`
            <li key=${id}>
              <input
                .value=${card.title ?? ""}
                @input=${(event: Event) =>
                  rename(id, (event.target as HTMLInputElement).value)}
              />
            </li>
          `,
        )}
      </ul>
    `;
  }
}
BoardList.define("board-list");
```

Focus, typed text, and caret position are preserved while others change the list or type in the same title (from `jods` 4.3+).

## ⚠️ Rules and gotchas

- **Connect** with any Yjs provider, such as `new WebsocketProvider(url, "board", ydoc)` from `y-websocket`. Offline edits merge when it reconnects.
- **Undo** with `history.undo()`. It reverts only your own changes. Undoing `add` also removes what others typed in that card.
- **Default every field when reading it.** If two people set the same field at once and one undoes it, Yjs can leave the card without that field (that is why sorting uses `order ?? 0` and title uses `title ?? ""`).
- **Use a `Y.Map` keyed by id, not a `Y.Array`.** Moving an item in a `Y.Array` is a delete plus an insert, which drops concurrent text edits in that card.
- **Deleting wins.** Text typed in a card while someone else deletes it is lost, even if they undo the delete.
- **Keep local UI state in a normal Jods store.** Filters, selections, or open dialogs stay local.

## 🔥 More than 1,000 cards

Copying every card on every keystroke gets expensive. Observe only the changed ids, and re-sort the id list only when a card is added, removed, or reordered (a longer path is a character edit inside a title, which does not change card order):

```ts
type Card = { title?: string; order?: number };

export const board = store<Record<string, Card>>({});
export const list = store<{ ids: string[] }>({ ids: [] });

cards.observeDeep((events) => {
  const changed = new Set<string>();

  for (const event of events) {
    if (event.path.length === 0) {
      event.changes.keys.forEach((change, id) => {
        if (change.action === "delete") delete board[id];
        else changed.add(id);
      });
    } else {
      changed.add(String(event.path[0]));
    }
  }

  for (const id of changed) {
    const card = cards.get(id);
    if (card) board[id] = card.toJSON() as Card;
  }

  if (events.some(({ path }) => path.length < 2)) {
    list.ids = [...cards.keys()].sort(
      (a, b) =>
        ((board[a]?.order ?? 0) - (board[b]?.order ?? 0)) ||
        a.localeCompare(b),
    );
  }
});
```

Let the list read `list.ids`, and make each card its own component that reads `board[id]`. With 5,000 cards, a remote keystroke takes under 1 ms instead of about 30 ms. See [one component per row](https://jods.run/guides/performance-best-practices.md#rows).
