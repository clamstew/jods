# Yjs + Jods

> Partagez un tableau avec des CRDT Yjs, et laissez Jods le projeter et l'afficher

[`jods/live`](https://jods.run/fr/guides/save-and-share.md) garde les changements de tout le monde, mais un texte est une seule valeur : quand deux personnes modifient le même texte au même moment, le dernier reste en entier. Si elles écrivent un texte ensemble, laissez [Yjs](https://docs.yjs.dev) détenir les données partagées en CRDT et laissez Jods les projeter et les afficher.

## 🛠️ Installer

```bash
npm install jods yjs lib0
```

## 🏆 Règle d'or

Écrivez chaque changement partagé dans Yjs, jamais directement dans le store Jods. N'utilisez pas `sync()` de `jods/live` ni `jods/history` sur les mêmes données partagées (utilisez `Y.UndoManager` à la place).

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

## 🧱 Composant

Commencez avec `jods/html`. Gardez la classe dans son propre fichier, importez le store de façon explicite, et appelez `define` après le corps de la classe :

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

Le focus, le texte saisi et la position du curseur sont conservés pendant que d'autres changent la liste ou tapent dans le même titre (depuis `jods` 4.3+).

## ⚠️ Règles et pièges

- **Connectez** avec n'importe quel fournisseur Yjs, par exemple `new WebsocketProvider(url, "board", ydoc)` de `y-websocket`. Les modifications hors ligne fusionnent à la reconnexion.
- **Annulez** avec `history.undo()`. Cela ne revient que sur vos propres changements. Annuler un `add` retire aussi ce que d'autres ont tapé dans cette carte.
- **Donnez une valeur par défaut à chaque champ à la lecture.** Si deux personnes fixent le même champ en même temps et que l'une annule, Yjs peut laisser la carte sans ce champ (c'est pourquoi le tri utilise `order ?? 0` et le titre utilise `title ?? ""`).
- **Utilisez un `Y.Map` indexé par id, pas un `Y.Array`.** Déplacer un élément dans un `Y.Array`, c'est une suppression plus une insertion, ce qui perd les éditions de texte concurrentes dans cette carte.
- **La suppression l'emporte.** Le texte tapé dans une carte pendant qu'une autre personne la supprime est perdu, même si elle annule ensuite la suppression.
- **Gardez l'état d'UI local dans un store Jods normal.** Filtres, sélections ou dialogues ouverts restent locaux.

## 🔥 Plus de 1 000 cartes

Copier chaque carte à chaque frappe devient coûteux. N'observez que les ids modifiés, et ne retriez la liste d'ids que lorsqu'une carte est ajoutée, retirée ou réordonnée (un chemin plus long est une édition de caractère dans un titre, qui ne change pas l'ordre) :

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

Laissez la liste lire `list.ids`, et faites de chaque carte son propre composant qui lit `board[id]`. Avec 5 000 cartes, une frappe distante prend moins de 1 ms au lieu d'environ 30 ms. Voir [un composant par ligne](https://jods.run/fr/guides/performance-best-practices.md#rows).
