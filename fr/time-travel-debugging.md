# 🕰️ Annuler et voyager dans le temps

> `history()` enregistre les changements d'un store. Utilisez-le pour des boutons annuler et rétablir, ou pour regarder chaque étape pendant le débogage.

```js
import { store } from "jods";
import { history } from "jods/history";

const counter = store({ count: 0 });
const counterHistory = history(counter);

counter.count = 1;
counter.count = 2;

counterHistory.undo(); // count vaut 1
counterHistory.undo(); // count vaut 0
counterHistory.redo(); // count vaut 1
```

Donnez-lui le nom du store : `counter` et `counterHistory`. Pour `counterStore`, laissez tomber `Store`.

## Boutons annuler et rétablir {#undo}

```js
import { store } from "jods";
import { JodsElement } from "jods/element";
import { history } from "jods/history";
import { html } from "jods/html";

const note = store({ text: "" });
const noteHistory = history(note);

class NoteEditor extends JodsElement {
  render() {
    return html`
      <textarea
        .value=${note.text}
        @input=${event => note.text = event.target.value}
      ></textarea>
      <button
        ?disabled=${!noteHistory.canUndo}
        @click=${noteHistory.undo}
      >
        Undo
      </button>
      <button
        ?disabled=${!noteHistory.canRedo}
        @click=${noteHistory.redo}
      >
        Redo
      </button>
    `;
  }
}
NoteEditor.define("note-editor");
```

`render()` lit `canUndo` et `canRedo`, donc les boutons se mettent à jour tout seuls.

À partir de la 4.6, les méthodes marchent aussi seules, comme dans `@click=${noteHistory.undo}` ou `const { undo, redo } = noteHistory`. Avec une version plus ancienne, écrivez `@click=${() => noteHistory.back()}` : `undo`, `redo`, `canUndo` et `canRedo` s'appelaient `back`, `forward`, `canBack` et `canForward`.

Lisez `canUndo`, `canRedo`, `entries` et `currentIndex` dans `noteHistory` à chaque fois. Une copie devient périmée sans erreur : le bouton d'annulation resterait désactivé.

Dans React ou Preact, lisez le store avec le hook et écrivez dans le store :

```jsx
import { store } from "jods";
import { history } from "jods/history";
import { useJods } from "jods/react";

const counterStore = store({ count: 0 });
const counterHistory = history(counterStore);

function Counter() {
  const { count } = useJods(counterStore);
  return (
    <>
      <p>{count}</p>
      <button onClick={() => counterStore.count++}>Add</button>
      <button onClick={counterHistory.undo}>Undo</button>
    </>
  );
}
```

## Qu'est-ce qu'une étape ? {#steps}

- **Chaque écriture est une étape,** y compris dans les listes et les objets, comme `push()` ou `cards[0].title = "New"`. Un clic qui écrit deux fois fait deux étapes, sauf si vous utilisez `batch()`.
- **Le texte saisi est une seule étape.** L'étape se termine après une pause d'une seconde, ou quand autre chose est écrit : un autre champ, un bouton, un autre onglet, `jods/sync`. Coller dans le champ en fait partie, mais effacer ou remplacer plus d'une lettre d'un coup commence une nouvelle étape, pour que l'annulation puisse rendre le texte. Une case à cocher, un curseur et une liste de choix sont une étape à chaque fois. Cela fonctionne quand le gestionnaire de `input` écrit dans le store, pas quand une minuterie ou une requête le fait plus tard. Avant la 4.7, chaque lettre est une étape.
- **Avec `throttleMs: 300`,** tous les changements dans les 300 ms qui suivent le premier forment une seule étape. C'est adapté aux valeurs qui changent d'elles-mêmes, comme une réponse qui arrive par morceaux. Le changement suivant commence une nouvelle étape.
- **`flush()` termine une étape tout de suite.** Continuer dans le même champ en commence alors une nouvelle.
- **[`batch()`](https://jods.run/fr/batch.md) réunit plusieurs écritures en une étape,** comme déplacer une carte d'une liste à une autre.
- **Annuler défait le dernier changement du store,** même s'il vient d'une autre personne ou d'un autre onglet. Avec `jods/persist/local`, ce qu'un autre onglet a changé en une fois est une seule étape. Avec `jods/sync`, il peut y en avoir plusieurs, une par clé. Mettez dans des stores séparés ce qui ne doit pas être annulé ensemble.
- **Après une annulation, un nouveau changement supprime les étapes à rétablir.**
- **Les valeurs `computed()` suivent.** Elles sont recalculées à partir de l'état restauré.
- **Un `Date`, `Map` ou `Set` le reste.** L'annulation rétablit la date de cette étape. Un changement dans un `Map` ou un `Set` n'est pas une étape, même si vous en mettez un nouveau : pour pouvoir l'annuler, utilisez des listes et des objets simples.

## Grands stores {#large-stores}

Chaque étape garde l'état tel qu'il était. Par défaut, 50 états sont conservés. L'un d'eux est l'état actuel : vous pouvez donc revenir de 49 étapes.

- Mettez ce qui peut être annulé dans un petit store à part. Ainsi, annuler ne touche pas au reste, comme un menu ouvert.
- `maxEntries` fixe un autre nombre d'états.
- Appelez `destroy()` quand vous n'avez plus besoin de l'historique.

Vous utilisez aussi [`persist`](https://jods.run/fr/state-persistence.md) ? Appelez d'abord `persist()`, puis `history()`. Sinon, annuler peut revenir avant le chargement de vos données.

## Seulement en développement {#only-in-development}

`history()` enregistre aussi en production, car les boutons d'annulation en ont besoin. Si vous ne le voulez que pour déboguer, mettez-le dans un fichier à part et chargez ce fichier en développement :

```js
// debug.js
import { history } from "jods/history";
import { cart } from "./stores.js";

window.cartHistory = history(cart);
```

```js
// main.js, tout en haut
if (import.meta.env.DEV) await import("./debug.js");
```

`import.meta.env.DEV` est propre à Vite. Avec webpack et la plupart des autres bundlers, écrivez `process.env.NODE_ENV !== "production"`. Avec Next.js, mettez cette ligne dans `instrumentation-client.js`, car `window` n'existe pas sur le serveur.

L'historique commence avec le store tel qu'il est au chargement de `debug.js`.

Vous pouvez maintenant l'utiliser dans la console du navigateur, et la page suit :

```js
cartHistory.entries; // chaque changement, avec son heure et son diff
cartHistory.undo(); // un pas en arrière
cartHistory.travelTo(0); // le début
```

Le build de production laisse de côté tout le fichier, et `jods/history` avec lui. Cela ne marche qu'avec `import()` à l'intérieur du `if`. Un `import` normal en haut du fichier est toujours inclus.

Toutes les options et tous les membres sont dans la [Référence de l'API](https://jods.run/fr/api-reference.md#history).
