# Yjs + Jods

> Comparte un tablero con CRDT de Yjs, y deja que Jods lo proyecte y lo pinte

[`jods/live`](https://jods.run/es/guides/save-and-share.md) conserva los cambios de todos, pero un texto es un solo valor: si dos personas editan el mismo texto en el mismo momento, se queda entero el último. Si escriben un texto juntas, deja que [Yjs](https://docs.yjs.dev) guarde los datos compartidos en CRDT y que Jods los proyecte y los pinte.

## 🛠️ Instalar

```bash
npm install jods yjs lib0
```

## 🏆 Regla de oro

Escribe cada cambio compartido en Yjs, nunca directamente en el store de Jods. No uses `sync()` de `jods/live` ni `jods/history` sobre los mismos datos compartidos (usa `Y.UndoManager` en su lugar).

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

## 🧱 Componente

Empieza con `jods/html`. Deja la clase en su propio archivo, importa el store de forma explícita y llama a `define` después del cuerpo de la clase:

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

El foco, el texto escrito y la posición del cursor se conservan mientras otros cambian la lista o escriben en el mismo título (desde `jods` 4.3+).

## ⚠️ Reglas y trampas

- **Conecta** con cualquier proveedor de Yjs, por ejemplo `new WebsocketProvider(url, "board", ydoc)` de `y-websocket`. Los cambios sin conexión se fusionan al reconectar.
- **Deshaz** con `history.undo()`. Solo revierte tus propios cambios. Deshacer un `add` también quita lo que otros escribieron en esa tarjeta.
- **Pon un valor por defecto a cada campo al leerlo.** Si dos personas fijan el mismo campo a la vez y una lo deshace, Yjs puede dejar la tarjeta sin ese campo (por eso el orden usa `order ?? 0` y el título usa `title ?? ""`).
- **Usa un `Y.Map` con clave por id, no un `Y.Array`.** Mover un ítem en un `Y.Array` es un borrado más una inserción, y eso pierde las ediciones concurrentes de texto en esa tarjeta.
- **Borrar gana.** El texto escrito en una tarjeta mientras otra persona la borra se pierde, aunque luego deshaga el borrado.
- **Guarda el estado local de la UI en un store normal de Jods.** Filtros, selecciones o diálogos abiertos se quedan locales.

## 🔥 Más de 1.000 tarjetas

Copiar todas las tarjetas en cada pulsación sale caro. Observa solo los ids que cambiaron, y vuelve a ordenar la lista de ids solo cuando se añade, se quita o se reordena una tarjeta (un path más largo es una edición de carácter dentro de un título, y no cambia el orden):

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

Deja que la lista lea `list.ids`, y haz que cada tarjeta sea su propio componente que lee `board[id]`. Con 5.000 tarjetas, una pulsación remota tarda menos de 1 ms en lugar de unos 30 ms. Mira [un componente por fila](https://jods.run/es/guides/performance-best-practices.md#rows).
