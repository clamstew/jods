# Quel outil choisir

> Un choix simple pour chaque tâche, et le moment où un outil plus précis devient utile

Commencez par le choix par défaut de chaque ligne. Passez à l'outil plus précis seulement quand la dernière colonne décrit votre application.

| Tâche | Par défaut | Plus précis | Changez quand |
| --- | --- | --- | --- |
| Afficher une liste | `.map()` dans `html` | `key=${id}` sur la ligne | les lignes se déplacent, ou contiennent des champs ou des composants |
| Grand tableau | un composant | [un composant par ligne](#rows) | il y a plus de 1 000 lignes et les cellules changent plusieurs fois par seconde |
| Données en direct | rien de spécial | [dessiner une fois par image](#live) | des centaines de messages par seconde changent une longue liste |
| Formulaire | `.value=${s.x}` avec `@input` | [des champs `name=`](https://jods.run/fr/guides/web-components.md#form-fields), lus à l'envoi | rien d'autre n'a besoin du brouillon pendant la saisie |
| Valeur dérivée | `computed()` | parcourir [`json(store).list`](https://jods.run/fr/api-reference.md) à l'intérieur | elle a 1 000 lignes ou plus, et le reste du store change moins souvent que la liste |
| Plusieurs écritures | des écritures simples | [`flush()`](https://jods.run/fr/api-reference.md#flush) ensuite | la ligne suivante a besoin de la nouvelle page |
| Annuler | [`history(store)`](https://jods.run/fr/time-travel-debugging.md) | un petit store à part pour ce qui peut être annulé | le store contient plus de 1 000 objets |
| Enregistrer | [`persist()`](https://jods.run/fr/guides/save-and-share.md) de `jods/live` | ajoutez `sync()` de `jods/live` | d'autres personnes doivent aussi l'avoir |

C'est à partir de 1 000 que nous avons mesuré une différence ; ce n'est pas une limite stricte. Si l'application est rapide, gardez le choix par défaut.

## Changez exactement ce que vous voulez changer

C'est la règle à retenir. Un composant se redessine seulement quand une valeur qu'il a lue change. Changez une valeur, et seuls ses lecteurs se redessinent. Remplacez l'objet qui la contient, et tout ce qui lit cet objet se redessine.

```js
// Avec 500 lignes à l'écran, 1 seule se redessine
store.votes[id]++;

// Les 500 se redessinent
store.votes = { ...store.votes, [id]: store.votes[id] + 1 };
```

Pour les tableaux, utilisez `push`, `splice` et `items[i].done = true` directement. Inutile de copier d'abord, comme dans React.

## Un composant par ligne {#rows}

Avec `.map()`, un changement exécute à nouveau le code de toutes les lignes et n'écrit que ce qui diffère. Pour la plupart des listes, c'est très bien. Quand des lignes isolées changent sans cesse, faites de chaque ligne son propre composant :

```js
const app = store({ todos: [{ id: 1, title: "Bury acorns", done: false }] });

class TodoRow extends JodsElement {
  static props = { todo: null };
  render({ todo }) {
    return html`
      <input type="checkbox" .checked=${todo.done} @change=${() => todo.done = !todo.done} />
      ${todo.title}
    `;
  }
}
TodoRow.define("todo-row");

class TodoList extends JodsElement {
  render() {
    return html`${app.todos.map(
      todo => html`<todo-row key=${todo.id} .todo=${todo}></todo-row>`
    )}`;
  }
}
TodoList.define("todo-list");
```

Un custom element se place par défaut à côté du précédent : ajoutez donc `todo-row { display: block; }` à votre CSS.

Donnez à la ligne l'objet lui-même (`.todo=${todo}`). Un changement de `todo.done` ne provoque plus que le rendu de cette ligne.

- **Le prix :** dessiner 1 000 lignes prend 40 ms au lieu de 36 ms, et demande plus de mémoire. Voir les [Benchmarks](https://jods.run/fr/benchmarks.md#page)
- **Dans une `<table>`**, donnez à la ligne `display: table-row` dans votre CSS, sinon ses cellules ne sont pas alignées

## Des centaines de changements par seconde {#live}

Un composant se dessine après chaque message. Quand il en arrive plus que l'écran ne peut en montrer, faites-le dessiner une fois par image :

```js
class StockTable extends JodsElement {
  update() {
    this.frame ||= requestAnimationFrame(() => {
      this.frame = 0;
      super.update();
    });
  }
  render() {
    return html`${stocks.list.map(stock => html`<p key=${stock.id}>${stock.name} ${stock.price}</p>`)}`;
  }
}
```

Avec 1 000 lignes, dont une change à chaque message, une page acceptait 1 400 messages par seconde sans cela et 68 000 avec (Chrome, jods 5.2.1). Pour la plupart des pages, le choix par défaut est assez rapide.

Si les messages arrivent par [`stream()`](https://jods.run/fr/streaming.md), `throttleMs: 200` y fait la même chose.

## Plusieurs écritures dans un clic font déjà une seule mise à jour

```js
save() {
  form.name = "Pip";
  form.age = 4;
  form.saved = true; // le composant se redessine une fois, un instant plus tard
}
```

`onUpdate`, `history` et `sync` sont eux aussi prévenus une seule fois, quand votre code a fini. La ligne suivante a besoin de la nouvelle page, par exemple pour donner le focus à un champ qui vient d'apparaître ? Appelez alors [`flush()`](https://jods.run/fr/api-reference.md#flush) après les changements.

`onUpdate(form, sendToServer)` s'exécute aussi une fois au début, et enverrait une requête au chargement de la page. [Sautez cette exécution](https://jods.run/fr/upgrading.md#skip-first)

## Annuler des mots, pas des lettres {#undo}

`history(note)` suffit : ce que quelqu'un tape dans un champ est une seule étape, jusqu'à une pause d'une seconde ou un autre changement. Avant la 4.7, chaque lettre est une étape.

Pour des valeurs qui changent d'elles-mêmes, comme une réponse qui arrive par morceaux, réunissez les changements de 300 ms :

```js
const chatHistory = history(chat, { throttleMs: 300 });
```

## N'appelez pas `json(store)` dans `render()`

Il lit tout, donc le composant se rend après chaque changement du store, même pour des clés qu'il n'affiche pas. Avant la 5.0, il ne suit pas le store et peut rester périmé. Lisez le store directement, ou placez l'appel à `json()` dans un `computed()`. Le composant ne se rend alors que lorsque le résultat change :

```js
store.total = computed(() =>
  json(store).items.reduce((sum, item) => sum + item.price, 0)
);
```

## Toujours lent ?

1. Comptez les rendus : `render() { console.count("row"); … }`. Si un changement redessine beaucoup de composants, cherchez un objet ou un tableau copié.
2. Si un seul rendu est lent, placez la partie la plus active dans son propre composant.
3. Si la page est longue, affichez moins de lignes. Aucune bibliothèque ne rend 10 000 lignes visibles peu coûteuses.

Voir aussi : [Réactivité fine](https://jods.run/fr/fine-grained-reactivity.md) pour le fonctionnement du suivi, et [Benchmarks](https://jods.run/fr/benchmarks.md) pour les mesures.
