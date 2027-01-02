# 🧬 Réactivité fine

> jods note quelles valeurs chaque lecteur utilise. Quand une valeur change, seuls ses lecteurs s'exécutent. Vous n'écrivez pas de sélecteurs.

```js
import { onUpdate, store } from "jods";

const app = store({ user: { name: "Pip" }, theme: "light", count: 0 });

onUpdate(app, () => console.log("Count:", app.count));
onUpdate(app, () => console.log("Theme:", app.theme));

app.count++; // seul le premier s'exécute
app.theme = "dark"; // seul le second s'exécute
```

Les deux s'exécutent aussi une fois au début. C'est ainsi que jods apprend ce qu'ils lisent.

## Ne lisez que ce qu'il vous faut {#read-the-store}

Un callback ne reçoit pas d'arguments. Il lit dans le store, et jods voit ce qu'il lit. **Un callback qui lit tout s'exécute après chaque changement :**

```js
// S'exécute après chaque changement du store
onUpdate(app, () => console.log(json(app)));

// S'exécute seulement quand count change
onUpdate(app, () => console.log(app.count));
```

Utilisez `json(app)` quand tous les changements vous intéressent, par exemple pour comparer l'ancien état et le nouveau avec `diff()`. Un callback qui ne lit rien dans le store s'exécute lui aussi quand quelque chose a changé.

## Qui lit quoi

| Lecteur | S'exécute de nouveau quand |
| --- | --- |
| `render()` dans un `JodsElement` | une valeur qu'il a lue change, une fois pour plusieurs écritures |
| `computed()` | une valeur qu'il a lue a changé, et que quelqu'un demande le résultat |
| `onUpdate(store, fn)` | une valeur qu'il a lue a changé, ou un `computed()` qu'il a lu donne une autre valeur, une fois pour plusieurs écritures |
| `useJods(store)` dans React, sans sélecteur | une valeur qu'il a lue a changé |
| `useJods(store)` dans Preact | une valeur qu'il a lue a changé |

Avec `onUpdate`, un callback qui lit `app.user.name` ne s'exécute pas quand `app.user.age` change. Lisez chaque valeur dont vous avez besoin. Jusqu'à la 5.x, les deux écritures l'exécutaient, car les deux sont sous `user`.

Dans React et dans Preact, `useJods(store)` note chaque valeur lue par le composant, y compris les clés imbriquées. Un composant qui lit `app.user.name` ne se rend pas à nouveau quand `app.user.age` change. `React.memo` ne voit pas un `push()`, car la liste reste le même objet : passez plutôt les valeurs que l'enfant affiche.

## Ce qu'il lit peut changer

jods prend de nouvelles notes à chaque exécution :

```js
onUpdate(app, () => {
  console.log(app.theme);
  if (app.showDetails) console.log(app.count);
});
```

Tant que `showDetails` est false, un changement de `count` n'exécute pas ce callback. Dès qu'il est true, si.

Les listes de clés comptent aussi. `Object.keys(app.user)`, `"age" in app.user` et la lecture d'une clé qui n'existe pas encore sont prévenus quand cette clé est ajoutée ou supprimée.

**Une liste compte comme un tout.** Qui lit `app.items[0]` s'exécute de nouveau quand n'importe quelle place de la liste reçoit un autre élément, aussi après un `push()`. Un changement à l'intérieur d'un autre élément, comme `app.items[1].done = true`, n'en est pas un.

**Les clés Symbol** servent à vos propres notes. En changer une n'est pas un changement du store : personne n'est prévenu, et `json()` l'omet. Un store imbriqué sous une clé Symbol garde ses propres lecteurs.

## Bon à savoir

- **Il s'exécute quand votre code a fini,** un instant après le changement. La ligne suivante en a besoin ? Appelez [`flush()`](https://jods.run/fr/api-reference.md#flush).
- **Une valeur dans une variable est une copie.** Après `const count = app.count`, `count` ne change jamais. Lisez `app.count` là où vous en avez besoin. Un objet, comme `const user = app.user`, reste connecté, jusqu'à ce que vous mettiez un autre objet à sa place.
- **Ne modifiez pas ce que vous lisez.** Un callback de `onUpdate` qui modifie une clé qu'il lit aussi se relance lui-même, deux fois de plus au maximum. Après un `await`, cela peut continuer sans fin. Pour une valeur qui dépend d'autres valeurs, utilisez `computed()`.
- **L'objet reste le même.** Après `app.items.push(1)`, `app.items` est toujours la même liste. Pour remarquer un tel changement, lisez une valeur comme `app.items.length`.
- **Lisez avant d'attendre.** Ce qu'un callback lit plus tard, par exemple après `await` ou dans un minuteur, n'est pas noté.
- **Une erreur n'arrête pas les autres.** Si un callback lève une erreur, tous les autres s'exécutent quand même. L'erreur est dans la console.
- **`json(store)` dans `render()` lit tout,** donc le composant se rend après chaque changement. Lisez les clés que vous affichez. [Que faire à la place](https://jods.run/fr/guides/performance-best-practices.md)

## Arrêter d'écouter

`onUpdate` retourne une fonction qui l'arrête :

```js
const stop = onUpdate(app, () => console.log(app.count));
stop();
```

Cette fonction a `Symbol.dispose`, donc `using stop = onUpdate(…)` l'arrête à la fin du bloc.

Les composants et les hooks le font tout seuls.

Voir aussi [ce qui se passe quand vous écrivez](https://jods.run/fr/guides/state-update-flow.md) et [quel outil utiliser](https://jods.run/fr/guides/performance-best-practices.md).
